package main

import (
	"context"
	"errors"
	"log/slog"
	"net/http"
	"os"
	"os/signal"
	"syscall"
	"time"

	"github.com/Ferousco-dev/beyond-social/server/internal/accounts"
	"github.com/Ferousco-dev/beyond-social/server/internal/alerts"
	"github.com/Ferousco-dev/beyond-social/server/internal/analysis"
	"github.com/Ferousco-dev/beyond-social/server/internal/apify"
	"github.com/Ferousco-dev/beyond-social/server/internal/assetlib"
	"github.com/Ferousco-dev/beyond-social/server/internal/assets"
	"github.com/Ferousco-dev/beyond-social/server/internal/auth"
	"github.com/Ferousco-dev/beyond-social/server/internal/autofill"
	"github.com/Ferousco-dev/beyond-social/server/internal/billing"
	"github.com/Ferousco-dev/beyond-social/server/internal/blog"
	"github.com/Ferousco-dev/beyond-social/server/internal/cast"
	"github.com/Ferousco-dev/beyond-social/server/internal/chat"
	"github.com/Ferousco-dev/beyond-social/server/internal/config"
	"github.com/Ferousco-dev/beyond-social/server/internal/credits"
	"github.com/Ferousco-dev/beyond-social/server/internal/database"
	"github.com/Ferousco-dev/beyond-social/server/internal/discovery"
	"github.com/Ferousco-dev/beyond-social/server/internal/editor"
	"github.com/Ferousco-dev/beyond-social/server/internal/ffmpeg"
	"github.com/Ferousco-dev/beyond-social/server/internal/gemini"
	"github.com/Ferousco-dev/beyond-social/server/internal/generate"
	httpserver "github.com/Ferousco-dev/beyond-social/server/internal/http"
	"github.com/Ferousco-dev/beyond-social/server/internal/insights"
	"github.com/Ferousco-dev/beyond-social/server/internal/jobs"
	"github.com/Ferousco-dev/beyond-social/server/internal/kie"
	"github.com/Ferousco-dev/beyond-social/server/internal/kietools"
	"github.com/Ferousco-dev/beyond-social/server/internal/longplan"
	"github.com/Ferousco-dev/beyond-social/server/internal/longvideo"
	"github.com/Ferousco-dev/beyond-social/server/internal/mailer"
	"github.com/Ferousco-dev/beyond-social/server/internal/media"
	"github.com/Ferousco-dev/beyond-social/server/internal/memory"
	"github.com/Ferousco-dev/beyond-social/server/internal/moves"
	"github.com/Ferousco-dev/beyond-social/server/internal/onboarding"
	"github.com/Ferousco-dev/beyond-social/server/internal/productpage"
	"github.com/Ferousco-dev/beyond-social/server/internal/providers"
	"github.com/Ferousco-dev/beyond-social/server/internal/publish"
	"github.com/Ferousco-dev/beyond-social/server/internal/purge"
	"github.com/Ferousco-dev/beyond-social/server/internal/quality"
	"github.com/Ferousco-dev/beyond-social/server/internal/realtime"
	"github.com/Ferousco-dev/beyond-social/server/internal/safenet"
	"github.com/Ferousco-dev/beyond-social/server/internal/secrets"
	"github.com/Ferousco-dev/beyond-social/server/internal/series"
	"github.com/Ferousco-dev/beyond-social/server/internal/shortlink"
	"github.com/Ferousco-dev/beyond-social/server/internal/social"
	"github.com/Ferousco-dev/beyond-social/server/internal/storage"
	"github.com/Ferousco-dev/beyond-social/server/internal/supabaseauth"
	"github.com/Ferousco-dev/beyond-social/server/internal/transform"
	"github.com/Ferousco-dev/beyond-social/server/internal/videoedit"
	"github.com/Ferousco-dev/beyond-social/server/internal/voicelink"
	"github.com/Ferousco-dev/beyond-social/server/internal/voiceswap"
	"github.com/Ferousco-dev/beyond-social/server/internal/weekplan"
	"github.com/Ferousco-dev/beyond-social/server/internal/worker"
	"github.com/Ferousco-dev/beyond-social/server/migrations"
)

func main() {
	if err := run(); err != nil {
		slog.Error("server exited", "error", err)
		os.Exit(1)
	}
}

func run() error {
	cfg, err := config.LoadFromEnv()
	if err != nil {
		return err
	}
	slog.SetDefault(newLogger(cfg))

	ctx, stop := signal.NotifyContext(context.Background(), os.Interrupt, syscall.SIGTERM)
	defer stop()

	pool, err := database.Connect(ctx, cfg.DatabaseURL)
	if err != nil {
		return err
	}
	defer pool.Close()

	if err := database.ApplyMigrations(ctx, pool, migrations.FS); err != nil {
		return err
	}

	hub := realtime.NewHub()
	creditStore := database.NewCreditStore(pool)
	creditService := credits.NewService(creditStore).WithUsage(database.NewUsageStore(pool))
	entitlements := credits.NewEntitlements(creditService, database.NewEntitlementCounter(pool))
	searchBiller := credits.NewActionBiller(creditService, credits.ActionDiscoverySearch)
	jobBiller := credits.NewJobBiller(creditService)
	jobService := jobs.NewService(database.NewJobStore(pool), hub).WithBiller(jobBiller)
	discoveryStore := database.NewDiscoveryStore(pool)
	linkResolver := shortlink.NewResolver()
	discoveryService := discovery.NewService(discoveryStore, hub).WithLinkResolver(linkResolver).WithBiller(searchBiller).WithQuota(entitlements.SearchAllowance)

	var sealer *secrets.Sealer
	if cfg.AppEncryptionKey != "" {
		if sealer, err = secrets.NewSealer(cfg.AppEncryptionKey); err != nil {
			return err
		}
	}
	vaultEnv := map[string]string{
		secrets.NameApify:        cfg.APIFYToken,
		secrets.NameKIE:          cfg.KIEAPIKey,
		secrets.NameKIEWebhook:   cfg.KIEWebhookHMACKey,
		secrets.NameGemini:       cfg.GeminiAPIKey,
		secrets.NameAlertWebhook: cfg.AlertWebhookURL,
	}
	for name, value := range cfg.SocialApps {
		vaultEnv[name] = value
	}
	vault := secrets.NewVault(database.NewSecretStore(pool), sealer, vaultEnv)
	// Alerts go to the chat webhook and to the admin's alert email; the email
	// sender is given its address and mailer below, once those exist.
	alertEmail := &alerts.EmailSender{}
	alertSenders := alerts.Senders{alerts.NewWebhook(vault.Key(secrets.NameAlertWebhook)), alertEmail}
	alertService := alerts.NewService(database.NewAlertStore(pool), alertSenders)

	apifyClient := apify.NewClientWithKey(vault.Key(secrets.NameApify))
	fetcher := safenet.NewFetcher(45 * time.Second)
	kieClient := kie.NewClientWithKey(vault.Key(secrets.NameKIE))
	checker := providers.NewChecker()
	geminiBase := ""
	if fake := cfg.E2EFakeProviders; fake != "" {
		// The end-to-end test stack: kie.ai, Apify and Gemini are a local fake, so nothing is generated or paid for.
		slog.Warn("fake providers are on: no real generation, scraping or AI", "at", fake)
		apifyClient = apifyClient.WithBaseURL(fake + "/apify")
		kieClient = kieClient.WithBaseURLs(fake+"/kie", fake+"/kie-upload")
		geminiBase = fake + "/gemini"
		checker.KIEBase = fake + "/kie"
		fetcher = fetcher.WithTestMedia(fake).WithTestStorage(cfg.SupabaseURL)
	}
	if local := cfg.LocalStorageURL(); local != "" {
		fetcher = fetcher.WithTestStorage(local)
	}
	actors := apify.Actors{TikTok: cfg.APIFYTikTokActor, Instagram: cfg.APIFYInstagramActor, YouTube: cfg.APIFYYouTubeActor}
	discoveryProcessor := discovery.NewProcessor(discoveryStore, apifyClient, actors, hub).WithAlerts(alertService).WithBiller(searchBiller)
	// Hosting a file at KIE sends it out of this server, which Render meters. The same
	// picture or recording is sent once a day, not once per clip.
	kieUploads := kie.NewUploadCache(kieClient, 24*time.Hour, 200)
	transformProcessor := &transform.Processor{
		Alerts:      alertService,
		Jobs:        jobService,
		Provider:    kieClient,
		Fetcher:     fetcher,
		Resolver:    transform.ApifyResolver{API: apifyClient, Actors: actors},
		CallbackURL: cfg.KIECallbackURL(),
	}

	footage := storage.NewClient(cfg.SupabaseURL, cfg.SupabaseServiceRoleKey)
	discoveryProcessor.WithCovers(fetcher, footage)
	mediaService := media.NewService(database.NewMediaStore(pool), footage, transformProcessor.Fetcher)
	settingsStore := database.NewSettingsStore(pool)
	generateService := generate.NewService(jobService).WithEngine(httpserver.VideoEngine(settingsStore))
	castStore := database.NewCastStore(pool)
	heroPhotos := &generate.HeroPhotos{Tasks: kieClient, Enabled: httpserver.HeroPhotosOn(settingsStore), Cast: castStore, Copies: mediaService, Uploader: kieUploads}
	faces := kietools.FaceFunc(func(ctx context.Context, userID, look, aspectRatio string) (string, error) {
		url, err := heroPhotos.Face(ctx, userID, look, aspectRatio)
		if errors.Is(err, generate.ErrHeroDrawing) {
			return "", kietools.ErrFaceDrawing
		}
		return url, err
	})
	lipSync, voiceModel := httpserver.LipSync(settingsStore), httpserver.VoiceModel(settingsStore)
	mediaBuilders := kietools.Builder{Files: mediaService, Fetcher: transformProcessor.Fetcher, Uploader: kieUploads, Faces: faces, LipSync: lipSync, VoiceModel: voiceModel}.Builders()
	transformProcessor.Builders = mediaBuilders
	transformProcessor.ResultKeys = kietools.ResultKeys
	assetStore := database.NewAssetStore(pool)
	assetService := assets.NewService(assetStore, mediaService)
	libraryStore := database.NewAssetLibraryStore(pool)
	assetLibrary := assetlib.NewService(libraryStore, mediaService).WithGroups(libraryStore).WithFiles(mediaService)
	liveAvatarService := kietools.NewLiveAvatarService(jobService, assetService, assetLibrary, mediaService)
	mediaBuilders[kietools.JobLiveAvatar] = kietools.LiveAvatarBuilder{Builder: kietools.Builder{Files: mediaService, Fetcher: transformProcessor.Fetcher, Uploader: kieUploads, LipSync: lipSync}}.BuildLiveAvatar

	aiUsage := database.NewAIUsageStore(pool)
	aiUsage.UserFallback = func(ctx context.Context) string {
		if id, ok := auth.IdentityFromContext(ctx); ok {
			return id.UserID
		}
		return ""
	}
	geminiClient, err := gemini.NewClient(gemini.Config{KeyFunc: vault.Key(secrets.NameGemini), Model: cfg.GeminiModel, FallbackModel: cfg.GeminiFallbackModel, Recorder: aiUsage, BaseURL: geminiBase})
	if err != nil {
		return err
	}
	heroPhotos.Check = quality.Stills{Model: geminiClient, Fetcher: fetcher}.Check
	mixer := ffmpeg.Find()
	var drawMoves func(context.Context, moves.Track) ([]byte, error)
	discoveryProcessor.WithReader(geminiClient)
	clipBuilder := generate.Builder{Pictures: mediaService, Uploader: kieClient, Director: generate.GeminiDirector{Client: geminiClient}, Hero: heroPhotos}
	if mixer.Available() {
		clipBuilder.Level = mixer.Leveled
		drawMoves = mixer.MovesVideo
		clipBuilder.Moves = mediaService.LoadMoves
		clipBuilder.Reference = mixer.ReferencePiece
	} else {
		slog.Warn("ffmpeg not found; voice samples are sent at the loudness they were recorded and references are followed in words only")
	}
	mediaBuilders[generate.JobType] = clipBuilder.Build
	clipChecker := quality.Checker{Model: geminiClient, Fetcher: fetcher, Face: func(ctx context.Context, job jobs.Job) string {
		req, err := generate.ParseArgs(job.Input)
		if err != nil {
			return ""
		}
		if req.PersonMediaID != "" {
			if !heroPhotos.Enabled(ctx) {
				return ""
			}
			return clipBuilder.PersonPhoto(ctx, job)
		}
		if req.Look == "" || req.ImageMediaID != "" {
			return ""
		}
		ratio := req.AspectRatio
		if ratio == "" {
			ratio = "9:16"
		}
		sheet, _ := heroPhotos.Known(ctx, job.UserID, req.Look, ratio)
		return sheet.Portrait
	}}
	transformProcessor.Checks = map[string]transform.Checker{
		generate.JobType:       clipChecker.Check,
		kietools.JobTalk:       clipChecker.CheckTalk,
		kietools.JobLiveAvatar: clipChecker.CheckTalk,
	}
	transformProcessor.SaveFaults = database.NewJobStore(pool).SaveFaults
	mediaBuilders[videoedit.JobType] = videoedit.Builder{Files: mediaService}.Build
	// ffmpeg puts the person's own sound back on an edit. Without it edits stay silent.
	editFinisher := videoedit.Finisher{Files: mediaService}
	if mixer.Available() {
		editFinisher.Mix = mixer.WithSound
	} else {
		slog.Warn("ffmpeg not found; edited videos will be silent")
	}
	transformProcessor.Finishers = map[string]transform.Finisher{videoedit.JobType: editFinisher.Finish}
	// With an ElevenLabs key saved and ffmpeg here, each clip gets the person's
	// own voice after it is delivered. Without either it keeps the voice the
	// video model gave it.
	ownVoices := voiceswap.Client{Key: vault.Key(secrets.NameElevenLabs)}
	if mixer.Available() {
		transformProcessor.Voice = voiceswap.Swapper{
			Voices: ownVoices,
			Files:  mediaService, Fetch: fetcher,
			SoundOf: mixer.SoundOf, Level: mixer.Leveled, Mix: mixer.WithSound,
		}
		transformProcessor.SaveVoice = database.NewJobStore(pool).SaveVoice
	}
	profileStore := database.NewProfileStore(pool).WithAdminEmails(cfg.AdminEmails)
	emails := mailer.NewNotifier(mailer.NewResend(vault.Key(secrets.NameResend), func(ctx context.Context) string {
		from, _, _ := settingsStore.Get(ctx, httpserver.EmailFromKey)
		return from
	}), profileStore, cfg.AppURL())
	alertEmail.To = func(ctx context.Context) string {
		to, _, _ := settingsStore.Get(ctx, httpserver.AlertEmailKey)
		return to
	}
	alertEmail.Mail = func(ctx context.Context, to string, a alerts.Alert) error {
		return emails.AdminAlert(ctx, to, a.Provider, a.Kind, a.Count)
	}
	transformProcessor.Notifier = emails
	transformProcessor.IsAdmin = profileStore.IsAdmin
	billingStore := database.NewBillingStore(pool)
	billingService := billing.NewService(billingStore, creditService, billing.NewStripe(vault.Key(secrets.NameStripeKey)), cfg.AppURL()).
		WithPlans(billingStore).WithNotifier(emails).WithTax(creditService.TaxEnabled)
	purger := purge.New(database.NewPurgeStore(pool), footage, media.Bucket, "avatar-footage")
	// TikTok and Meta must approve the stats scopes before sign-in may ask for them.
	youtube := social.NewYouTube()
	tiktok := social.NewTikTok().WithStats(os.Getenv("TIKTOK_STATS") == "on")
	instagram := social.NewInstagram().WithInsights(os.Getenv("INSTAGRAM_INSIGHTS") == "on")
	socialProviders := []social.Provider{youtube, tiktok, instagram}
	publishers := map[social.Platform]social.Publisher{social.YouTube: youtube, social.TikTok: tiktok, social.Instagram: instagram}
	switch {
	case cfg.SocialSandbox && cfg.IsProduction():
		slog.Error("SOCIAL_SANDBOX is ignored in production; real platforms are used")
	case cfg.SocialSandbox:
		// Test stand-ins: signing in and posting work without any platform keys.
		slog.Warn("social sandbox is on: posts go nowhere")
		socialProviders, publishers = nil, map[social.Platform]social.Publisher{}
		for _, p := range social.Platforms {
			sb := social.Sandbox{For: p}
			socialProviders = append(socialProviders, sb)
			publishers[p] = sb
		}
	}
	var socialSealer social.Sealer
	if sealer != nil {
		socialSealer = sealer
	}
	socialService := social.NewService(database.NewSocialStore(pool), socialSealer, vaultKeys(vault),
		func(p social.Platform) string { return cfg.SocialRedirectURL(string(p)) }, socialProviders...)
	postStore := database.NewPostStore(pool)
	postService := publish.NewService(postStore, jobService, socialService)
	analysisService := analysis.NewService(jobService).WithLinks(linkResolver).WithWatched(database.NewJobStore(pool))
	analysisProcessor := &analysis.Processor{
		Jobs: jobService, Watcher: geminiClient, Resolver: transformProcessor.Resolver,
		Fetcher: transformProcessor.Fetcher, Uploads: mediaService, Stored: mediaService, Alerts: alertService, Crashes: alertService,
	}

	postProcessor := &publish.Processor{
		Store: postStore, Fetcher: transformProcessor.Fetcher, Vault: footage, Tokens: socialService,
		Publishers: publishers, Alerts: alertService,
	}
	insightsService := insights.NewService(database.NewMetricsStore(pool), socialService, youtube)
	if os.Getenv("TIKTOK_STATS") == "on" {
		insightsService.WithPlatform(social.TikTok, tiktok)
	}
	if os.Getenv("INSTAGRAM_INSIGHTS") == "on" {
		insightsService.WithPlatform(social.Instagram, instagram)
	}
	go insights.NewCollector(insightsService, 15*time.Minute).Run(ctx)
	memoryStore := database.NewMemoryStore(pool)
	memoryService := memory.NewService(memoryStore)
	spendStore := database.NewSpendStore(pool)
	jobService.WithObserver(credits.NewSpendRecorder(jobBiller, spendStore)).WithObserver(alerts.NewJobWatch(alertSenders))

	editorStore := database.NewEditorStore(pool)
	videoFunds := newVideoFunds(pool, checker, vault.Key(secrets.NameKIE), generateService, spendStore, alertService)
	longVideos := &longvideo.Service{
		Funds:    videoFunds,
		Store:    database.NewLongVideoStore(pool),
		Scenes:   editorScenes{generate: generateService, credits: creditService, builder: clipBuilder},
		Voices:   kietools.NewService(jobService),
		Talking:  kietools.NewTalkingScenes(jobService, transformProcessor.Fetcher, kietools.NewService(jobService)),
		Jobs:     jobService,
		Media:    mediaService,
		Notifier: emails,
	}
	app := httpserver.NewApp(httpserver.Deps{
		SoundMixer:             mixer.Available(),
		Media:                  mediaService,
		DrawMoves:              drawMoves,
		Social:                 socialService,
		Posts:                  postService,
		AppURL:                 cfg.AppURL(),
		Accounts:               accounts.NewService(profileStore).WithGranter(creditService),
		AdminProfiles:          profileStore,
		Credits:                creditService,
		Prices:                 creditService,
		CreditAdmin:            credits.NewAdmin(database.NewAdminCreditStore(creditStore)),
		AdminUserDetails:       database.NewAdminCreditStore(creditStore),
		CreditLedger:           creditService,
		Blog:                   blog.NewService(database.NewBlogStore(pool)),
		BlogImages:             footage,
		BlogWebhookSecret:      vault.Optional(secrets.NameBlogWebhook),
		Monitor:                database.NewMonitorStore(pool),
		MonitorKey:             vault.Optional(secrets.NameMonitorKey),
		Insights:               insightsService,
		AssetGroups:            assetService,
		AssetLibrary:           assetLibrary,
		Onboarding:             onboarding.NewService(database.NewOnboardingStore(pool), assetLibrary),
		Cast:                   cast.NewService(castStore, mediaService),
		Series:                 series.NewService(database.NewSeriesStore(pool)),
		VoiceLinks:             voicelink.NewService(database.NewVoiceLinkStore(pool)),
		LibraryGroups:          assetLibrary,
		Autofill:               autofill.NewService(geminiClient, assetLibrary).WithUploads(mediaService).WithPages(productpage.Reader{Fetcher: fetcher}),
		Monitoring:             database.NewMonitoringStore(pool),
		Probe:                  providers.NewChecker(),
		Alerts:                 alertService,
		LiveAvatar:             liveAvatarService,
		LiveAvatarScripts:      chat.NewModelScriptWriter(geminiClient),
		Vault:                  vault,
		PublicBaseURL:          cfg.PublicBaseURL,
		Library:                database.NewLibraryStore(pool),
		Editor:                 editorStore,
		EditorPosters:          editorStore,
		Assistant:              editor.NewModelAssistant(geminiClient),
		Memory:                 memoryService,
		AssistBiller:           credits.NewActionBiller(creditService, credits.ActionEditorAssist),
		Transcriber:            editor.NewModelTranscriber(geminiClient, transformProcessor.Fetcher),
		Voiceover:              kietools.NewService(jobService),
		Billing:                billingService,
		Usage:                  creditService,
		PaymentFailing:         billingStore.PaymentFailing,
		BillingAdmin:           billingStore,
		RevenueHistory:         billingStore,
		Spend:                  spendStore,
		EmailSettings:          settingsStore,
		AlertMail:              emails,
		SignIns:                supabaseauth.NewAdmin(cfg.SupabaseURL, cfg.SupabaseServiceRoleKey),
		Recovery:               supabaseauth.NewAdmin(cfg.SupabaseURL, cfg.SupabaseServiceRoleKey),
		ResetMail:              emails,
		Purger:                 purger,
		StripeWebhookSecret:    vault.Optional(secrets.NameStripeWebhook),
		Watcher:                editor.NewModelWatcher(geminiClient, transformProcessor.Fetcher),
		WatchBiller:            credits.NewActionBiller(creditService, credits.ActionEditorWatch),
		AutofillBiller:         credits.NewActionBiller(creditService, credits.ActionAutofill),
		WeekPlans:              weekplan.NewService(geminiClient, database.NewWeekPlanStore(pool), memoryService.Block).WithHistory(database.NewWeekPlanHistory(pool)).WithAssets(database.NewWeekPlanAssets(pool)).WithExamples(weekplan.NewIndustryExamples(discoveryStore)),
		WeekPlanBiller:         credits.NewActionBiller(creditService, "week_plan"),
		CaptionWriteBiller:     credits.NewActionBiller(creditService, credits.ActionPostCaption),
		ScriptBiller:           credits.NewActionBiller(creditService, credits.ActionScriptWrite),
		Scenes:                 editorScenes{generate: generateService, credits: creditService, builder: clipBuilder},
		LongPlans:              longplan.New(geminiClient).WithPictures(geminiClient, mediaService),
		TalkingScenes:          kietools.NewTalkingScenes(jobService, transformProcessor.Fetcher, kietools.NewService(jobService)),
		LongVideos:             longVideos,
		Funds:                  videoFunds,
		VoiceStates:            database.NewJobStore(pool).VoiceStates,
		LongVoice:              func(ctx context.Context) bool { return mixer.Available() && ownVoices.On(ctx) },
		Audit:                  database.NewAuditStore(pool),
		Jobs:                   jobService,
		Discovery:              discoveryService,
		Transform:              transform.NewService(jobService, discoveryService),
		Analyses:               analysisService,
		Reconciler:             transformProcessor,
		WebhookHMACKey:         vault.Optional(secrets.NameKIEWebhook),
		RequireSignedCallbacks: cfg.IsProduction(),
		Verifier: auth.NewVerifier(auth.Options{
			Issuer:      cfg.Issuer(),
			JWKSURL:     cfg.JWKSURL(),
			HS256Secret: cfg.SupabaseJWTSecret,
		}).WithSessions(database.NewSessionStore(pool)),
		Database:       pool,
		Hub:            hub,
		AllowedOrigins: cfg.AllowedOrigins,
	})

	srv := &http.Server{
		Addr:              ":" + cfg.HTTPPort,
		Handler:           app.Handler(),
		ReadHeaderTimeout: 3 * time.Second,
		WriteTimeout:      180 * time.Second,
		IdleTimeout:       60 * time.Second,
	}

	sweeper := &credits.Sweeper{Open: creditStore, Jobs: jobBiller, Searches: searchBiller, Requests: credits.NewActionBiller(creditService, credits.ActionEditorAssist)}
	monitor := &providers.Monitor{
		Checker: checker, Key: vault.Key, Alerts: alertService,
		Snapshot:  creditStore.SaveSnapshot,
		Clear:     alertService.Clear,
		Threshold: func(ctx context.Context, key string) (int, bool, error) { return creditStore.Setting(ctx, key) },
	}
	go sweeper.Run(ctx)
	go purger.Run(ctx, 10*time.Minute)
	go assetStore.RunPruner(ctx, time.Minute)
	go monitor.Run(ctx)
	ledgerCheck := &credits.LedgerCheck{
		Find: creditStore.LedgerMismatches,
		Report: func(ctx context.Context, found []credits.Mismatch) {
			alertService.LedgerMismatch(ctx, len(found), found[0].UserID)
		},
		Healthy: func(ctx context.Context) { alertService.Clear(ctx, alerts.LedgerProvider) },
	}
	go ledgerCheck.Run(ctx)

	workers := make(chan struct{})
	go func() {
		defer close(workers)
		worker.Run(ctx, 2*time.Second,
			&worker.Pool[discovery.Discovery]{
				Name: "discovery", Capacity: 3, Timeout: 2 * time.Minute,
				Claim: func(ctx context.Context, n int) ([]discovery.Discovery, error) {
					return discoveryStore.Claim(ctx, n, discovery.Lease)
				},
				Handle: discoveryProcessor.Handle,
			},
			&worker.Pool[jobs.Job]{
				Name: "video_transform", Capacity: 4, Timeout: transform.HandleTimeout,
				Claim: func(ctx context.Context, n int) ([]jobs.Job, error) {
					return jobService.Claim(ctx, transform.JobType, n, transform.Lease)
				},
				Handle: transformProcessor.Handle,
			},
			&worker.Pool[jobs.Job]{
				Name: "video_analysis", Capacity: 3, Timeout: analysis.HandleTimeout,
				Claim: func(ctx context.Context, n int) ([]jobs.Job, error) {
					return jobService.Claim(ctx, analysis.JobType, n, analysis.Lease)
				},
				Handle: analysisProcessor.Handle,
			},
			&worker.Pool[jobs.Job]{
				Name: "video_fetch", Capacity: 3, Timeout: analysis.HandleTimeout,
				Claim: func(ctx context.Context, n int) ([]jobs.Job, error) {
					return jobService.Claim(ctx, analysis.FetchJobType, n, analysis.Lease)
				},
				Handle: analysisProcessor.HandleFetch,
			},
			&worker.Pool[jobs.Job]{
				Name: "video_generate", Capacity: 3, Timeout: transform.HandleTimeout,
				Claim: func(ctx context.Context, n int) ([]jobs.Job, error) {
					return jobService.Claim(ctx, generate.JobType, n, transform.Lease)
				},
				Handle: transformProcessor.Handle,
			},
			&worker.Pool[jobs.Job]{
				Name: "video_edit", Capacity: 2, Timeout: transform.HandleTimeout,
				Claim: func(ctx context.Context, n int) ([]jobs.Job, error) {
					return jobService.Claim(ctx, videoedit.JobType, n, transform.Lease)
				},
				Handle: transformProcessor.Handle,
			},
			&worker.Pool[jobs.Job]{
				Name: "talking_photo", Capacity: 3, Timeout: transform.HandleTimeout,
				Claim: func(ctx context.Context, n int) ([]jobs.Job, error) {
					return jobService.Claim(ctx, kietools.JobTalk, n, transform.Lease)
				},
				Handle: transformProcessor.Handle,
			},
			&worker.Pool[jobs.Job]{
				Name: "live_avatar", Capacity: 3, Timeout: transform.HandleTimeout,
				Claim: func(ctx context.Context, n int) ([]jobs.Job, error) {
					return jobService.Claim(ctx, kietools.JobLiveAvatar, n, transform.Lease)
				},
				Handle: transformProcessor.Handle,
			},
			&worker.Pool[jobs.Job]{
				Name: "speech", Capacity: 3, Timeout: transform.HandleTimeout,
				Claim: func(ctx context.Context, n int) ([]jobs.Job, error) {
					return jobService.Claim(ctx, kietools.JobSpeech, n, transform.Lease)
				},
				Handle: transformProcessor.Handle,
			},
			&worker.Pool[jobs.Job]{
				Name: "music", Capacity: 3, Timeout: transform.HandleTimeout,
				Claim: func(ctx context.Context, n int) ([]jobs.Job, error) {
					return jobService.Claim(ctx, kietools.JobMusic, n, transform.Lease)
				},
				Handle: transformProcessor.Handle,
			},
			&worker.Pool[longvideo.Video]{
				Name: "long_videos", Capacity: 4, Timeout: longvideo.StepTimeout,
				Claim: func(ctx context.Context, n int) ([]longvideo.Video, error) {
					return longVideos.Store.Claim(ctx, n, longvideo.Lease)
				},
				Handle: longVideos.Handle,
			},
			&worker.Pool[publish.Post]{
				Name: "posts", Capacity: 2, Timeout: publish.HandleTimeout,
				Claim: func(ctx context.Context, n int) ([]publish.Post, error) {
					return postStore.Claim(ctx, n, publish.Lease)
				},
				Handle: postProcessor.Handle,
			},
		)
	}()

	serveErr := make(chan error, 1)
	go func() {
		slog.Info("server listening", "addr", srv.Addr, "env", cfg.Environment)
		serveErr <- srv.ListenAndServe()
	}()

	select {
	case err := <-serveErr:
		return err
	case <-ctx.Done():
	}

	slog.Info("shutting down")
	shutdownCtx, cancel := context.WithTimeout(context.Background(), cfg.ShutdownTimeout)
	defer cancel()

	// Hijacked WebSocket connections are invisible to srv.Shutdown, so the hub
	// closes them itself.
	hub.Close(shutdownCtx)
	// Requests get the whole deadline too. Waiting for the workers first would
	// leave a person's half-answered request none.
	served := make(chan error, 1)
	go func() { served <- srv.Shutdown(shutdownCtx) }()
	select {
	case <-workers:
	case <-shutdownCtx.Done():
		slog.Warn("background work did not finish before the shutdown deadline; leases will expire and it will resume")
	}
	if err := <-served; err != nil && !errors.Is(err, http.ErrServerClosed) {
		return err
	}
	slog.Info("server stopped cleanly")
	return nil
}

func newLogger(cfg config.Config) *slog.Logger {
	var level slog.Level
	if err := level.UnmarshalText([]byte(cfg.LogLevel)); err != nil {
		level = slog.LevelInfo
	}
	return slog.New(slog.NewJSONHandler(os.Stdout, &slog.HandlerOptions{Level: level}))
}

// vaultKeys adapts the key vault to what the social service reads by name.
func vaultKeys(v *secrets.Vault) social.Keys {
	return func(ctx context.Context, name string) (string, error) { return v.Key(name)(ctx) }
}
