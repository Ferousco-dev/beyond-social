// Package httpserver wires the REST API and WebSocket endpoint.
package httpserver

import (
	"context"
	"net/http"

	"github.com/Ferousco-dev/beyond-social/server/internal/accounts"
	"github.com/Ferousco-dev/beyond-social/server/internal/alerts"
	"github.com/Ferousco-dev/beyond-social/server/internal/auth"
	"github.com/Ferousco-dev/beyond-social/server/internal/billing"
	"github.com/Ferousco-dev/beyond-social/server/internal/chat"
	"github.com/Ferousco-dev/beyond-social/server/internal/discovery"
	"github.com/Ferousco-dev/beyond-social/server/internal/editor"
	"github.com/Ferousco-dev/beyond-social/server/internal/jobs"
	"github.com/Ferousco-dev/beyond-social/server/internal/kietools"
	"github.com/Ferousco-dev/beyond-social/server/internal/library"
	"github.com/Ferousco-dev/beyond-social/server/internal/realtime"
	"github.com/Ferousco-dev/beyond-social/server/internal/storyboard"
	"github.com/Ferousco-dev/beyond-social/server/internal/transform"
)

// Pinger reports whether a dependency is reachable; *pgxpool.Pool satisfies it.
type Pinger interface {
	Ping(ctx context.Context) error
}

type Deps struct {
	// SoundMixer says whether ffmpeg is installed, which edits need to keep the
	// person's own sound. /ready reports it so a deploy shows when it is missing.
	SoundMixer bool
	Jobs       *jobs.Service
	Discovery  *discovery.Service
	Transform  *transform.Service
	Analyses   AnalysisStarter
	Reconciler Reconciler
	// Webhook secrets are read per request so an admin can rotate them live.
	WebhookHMACKey func(ctx context.Context) string
	// RequireSignedCallbacks refuses provider callbacks while no webhook secret
	// is set, instead of accepting them unsigned. On in production.
	RequireSignedCallbacks bool
	Workflows              WorkflowService

	Accounts            *accounts.Service
	AdminProfiles       AdminProfileStore
	Alerts              *alerts.Service
	LiveAvatar          *kietools.LiveAvatarService
	LiveAvatarScripts   chat.ScriptWriter
	StripeWebhookSecret func(ctx context.Context) string
	Vault               CredentialVault
	Credits             CreditReader
	Prices              CreditQuoter
	Chat                ChatService
	Media               MediaService
	Social              SocialService
	Posts               PostService
	Library             library.Store
	Editor              editor.Store
	EditorPosters       editor.Posters
	Assistant           editor.Assistant
	Memory              MemoryService
	AssistBiller        ResourceBiller
	Transcriber         editor.Transcriber
	CaptionBiller       ResourceBiller
	Watcher             editor.Watcher
	Storyboards         storyboard.Writer
	Voiceover           VoiceoverSubmitter
	StoryboardBiller    ResourceBiller
	Billing             BillingService
	Usage               UsageService
	// PaymentFailing says whether a member's renewal payment failed. Optional: nil reads as never.
	PaymentFailing func(ctx context.Context, userID string) (bool, error)
	BillingAdmin   billing.AdminReader
	RevenueHistory RevenueHistoryReader
	Spend          SpendReader
	EmailSettings  EmailSettings
	// AlertMail sends the sample alert when an admin saves the alert address.
	AlertMail AlertTester
	SignIns   accounts.SignInRemover
	// Recovery and ResetMail send the password reset email, from our own sender.
	Recovery  RecoveryTokens
	ResetMail ResetMailer
	Purger    interface {
		Purge(ctx context.Context, userID string) error
	}
	WatchBiller ResourceBiller
	// AutofillBiller, CaptionWriteBiller and ScriptBiller charge the small AI text actions. Nil leaves them free (tests).
	AutofillBiller     ResourceBiller
	CaptionWriteBiller ResourceBiller
	ScriptBiller       ResourceBiller
	// WeekPlans and WeekPlanBiller write a person's ideas for the week. Nil hides the routes.
	WeekPlans      WeekPlans
	WeekPlanBiller ResourceBiller
	Scenes         SceneService
	// LongPlans cuts long videos into parts with Gemini; nil turns the route off.
	LongPlans LongPlanner
	// TalkingScenes lip-syncs long video parts said to the camera; nil turns the route off.
	TalkingScenes TalkingSceneSubmitter
	// LongVideos makes long videos on the server; nil turns the routes off.
	LongVideos LongVideoService
	// Compose is the New Video composer; nil turns its routes off.
	Compose ComposeService
	// AppURL is the web app the sign-in redirects back into.
	AppURL string
	// PublicBaseURL is this service's own address, reported by the admin setup check.
	PublicBaseURL    string
	CreditAdmin      CreditAdmin
	AdminUserDetails AdminUserDetailReader
	Monitoring       AdminMonitoring
	CreditLedger     CreditLedger
	Blog             BlogService
	// BlogImages stores blog pictures; nil turns picture uploads off.
	BlogImages BlogImages
	// BlogWebhookSecret is the key an AI writing tool uses to publish posts.
	BlogWebhookSecret func(ctx context.Context) string
	Insights          InsightsService
	AssetGroups       AssetGroups
	AssetLibrary      AssetLibrary
	// VoiceLinks lets a phone record a voice through a QR code. Nil turns it off.
	VoiceLinks VoiceLinks
	// LibraryGroups files library assets into named groups. Nil turns groups off.
	LibraryGroups LibraryGroups
	// Autofill fills the video form from one sentence. Nil turns it off.
	Autofill       Autofill
	Probe          CredentialProbe
	Audit          Auditor
	Verifier       *auth.Verifier
	Database       Pinger
	Hub            *realtime.Hub
	AllowedOrigins []string
}

type App struct {
	deps   Deps
	limits *limiter
	resets *resetGate
	// rewrites caps the composer's prompt suggestions per person.
	rewrites *rewriteGate
	// drafts caps free script drafts, which cost a model call and the person nothing.
	drafts *rewriteGate
	// autofills caps free form filling.
	autofills *rewriteGate
	// blogDeliveries caps calls to the blog webhook, right key or wrong, so its key cannot be guessed.
	blogDeliveries *rewriteGate
	// longPlans caps free long video plans.
	longPlans *rewriteGate
	// pageErrors caps page error reports per person, allPageErrors for everyone together.
	pageErrors    *rewriteGate
	allPageErrors *rewriteGate
}

func NewApp(deps Deps) *App {
	return &App{deps: deps, limits: newLimiter(), resets: newResetGate(), rewrites: newRewriteGate(), drafts: newHourlyGate(scriptDraftsPerHour), autofills: newHourlyGate(autofillsPerHour), blogDeliveries: newHourlyGate(blogDeliveriesPerHour), longPlans: newHourlyGate(longPlansPerHour),
		pageErrors: newHourlyGate(pageErrorsPerPersonHour), allPageErrors: newHourlyGate(pageErrorsPerHour)}
}

func (a *App) Handler() http.Handler {
	mux := http.NewServeMux()

	// Unauthenticated: probes and the WebSocket, which authenticates in-band.
	mux.HandleFunc("GET /health", a.health)
	mux.HandleFunc("GET /ready", a.ready)
	mux.Handle("GET /ws", realtime.NewHandler(realtime.Options{
		Hub:            a.deps.Hub,
		Verifier:       a.deps.Verifier,
		AllowedOrigins: a.deps.AllowedOrigins,
	}))

	// Authenticated by KIE's signature (and re-verified against KIE's API), not a user token.
	mux.HandleFunc("POST /api/v1/callbacks/kie", a.kieCallback)

	mux.HandleFunc("POST /api/v1/callbacks/stripe", a.stripeCallback)
	// Unauthenticated by nature: the person asking has forgotten their password.
	mux.HandleFunc("POST /api/v1/auth/password-reset", a.requestPasswordReset)
	mux.Handle("GET /api/v1/packs", shared(http.HandlerFunc(a.listPacks)))
	mux.Handle("GET /api/v1/plans", shared(http.HandlerFunc(a.plans)))
	mux.Handle("GET /api/v1/blog", shared(http.HandlerFunc(a.listBlogPosts)))
	mux.Handle("GET /api/v1/blog/{slug}", shared(http.HandlerFunc(a.getPost)))
	mux.HandleFunc("POST /api/v1/callbacks/blog", a.receiveArticle)
	if a.deps.BlogImages != nil {
		mux.Handle("GET /api/v1/blog/images/{name}", shared(http.HandlerFunc(a.blogImage)))
		mux.Handle("GET /api/v1/covers/{platform}/{id}", shared(http.HandlerFunc(a.cover)))
	}

	authenticated := auth.Middleware(a.deps.Verifier, writeUnauthorized)
	protected := func(h http.Handler) http.Handler { return authenticated(a.limitPerUser(a.requireActiveAccount(h))) }
	mux.Handle("GET /api/v1/me", protected(http.HandlerFunc(a.me)))
	if a.deps.LongPlans != nil {
		mux.Handle("POST /api/v1/editor/long-plan", protected(http.HandlerFunc(a.planLongVideo)))
	}
	if a.deps.TalkingScenes != nil {
		mux.Handle("POST /api/v1/editor/talking-scenes", protected(http.HandlerFunc(a.createTalkingScene)))
	}
	if a.deps.LongVideos != nil {
		mux.Handle("POST /api/v1/editor/long-videos", protected(http.HandlerFunc(a.createLongVideo)))
		mux.Handle("GET /api/v1/editor/long-videos/{id}", protected(http.HandlerFunc(a.getLongVideo)))
		mux.Handle("GET /api/v1/editor/long-videos", protected(http.HandlerFunc(a.recentLongVideos)))
	}
	if a.deps.WeekPlans != nil {
		mux.Handle("GET /api/v1/week-plan", protected(http.HandlerFunc(a.getWeekPlan)))
		mux.Handle("POST /api/v1/week-plan", protected(http.HandlerFunc(a.makeWeekPlan)))
	}
	if a.deps.Alerts != nil {
		mux.Handle("POST /api/v1/page-errors", protected(http.HandlerFunc(a.reportPageError)))
	}
	mux.Handle("GET /api/v1/jobs", protected(revalidated(http.HandlerFunc(a.listJobs))))
	mux.Handle("GET /api/v1/jobs/{id}", protected(http.HandlerFunc(a.getJob)))
	mux.Handle("POST /api/v1/jobs/video-transform", protected(http.HandlerFunc(a.createTransform)))
	mux.Handle("GET /api/v1/admin/alerts", protected(a.requireAdmin(a.listAlerts)))
	mux.Handle("GET /api/v1/admin/video-settings", protected(a.requireAdmin(a.getVideoSettings)))
	mux.Handle("PUT /api/v1/admin/video-settings", protected(a.requireAdmin(a.setVideoSettings)))
	mux.Handle("GET /api/v1/admin/alerts/email", protected(a.requireAdmin(a.getAlertEmail)))
	mux.Handle("PUT /api/v1/admin/alerts/email", protected(a.requireAdmin(a.setAlertEmail)))
	mux.Handle("GET /api/v1/admin/monitoring", protected(a.requireAdmin(a.monitoringSnapshot)))
	mux.Handle("POST /api/v1/admin/alerts/{id}/resolve", protected(a.requireAdmin(a.resolveAlert)))
	mux.Handle("GET /api/v1/admin/blog", protected(a.requireAdmin(a.listAllPosts)))
	mux.Handle("POST /api/v1/admin/blog", protected(a.requireAdmin(a.createBlogPost)))
	mux.Handle("GET /api/v1/admin/blog/{id}", protected(a.requireAdmin(a.getAnyPost)))
	mux.Handle("PUT /api/v1/admin/blog/{id}", protected(a.requireAdmin(a.updatePost)))
	mux.Handle("DELETE /api/v1/admin/blog/{id}", protected(a.requireAdmin(a.deletePost)))
	if a.deps.BlogImages != nil {
		mux.Handle("POST /api/v1/admin/blog/images", protected(a.requireAdmin(a.blogImageSlot)))
	}
	mux.Handle("GET /api/v1/asset-groups", protected(revalidated(http.HandlerFunc(a.listAssetGroups))))
	mux.Handle("POST /api/v1/asset-groups", protected(http.HandlerFunc(a.createAssetGroup)))
	mux.Handle("GET /api/v1/asset-groups/{id}", protected(http.HandlerFunc(a.getAssetGroup)))
	mux.Handle("PUT /api/v1/asset-groups/{id}", protected(http.HandlerFunc(a.updateAssetGroup)))
	mux.Handle("DELETE /api/v1/asset-groups/{id}", protected(http.HandlerFunc(a.deleteAssetGroup)))
	mux.Handle("POST /api/v1/asset-groups/{id}/consent", protected(http.HandlerFunc(a.consentAssetGroup)))
	mux.Handle("GET /api/v1/assets", protected(revalidated(http.HandlerFunc(a.listLibraryAssets))))
	mux.Handle("GET /api/v1/assets/groups", protected(revalidated(http.HandlerFunc(a.listLibraryGroups))))
	mux.Handle("POST /api/v1/assets/groups", protected(http.HandlerFunc(a.createLibraryGroup)))
	mux.Handle("PATCH /api/v1/assets/groups/{id}", protected(http.HandlerFunc(a.renameLibraryGroup)))
	mux.Handle("DELETE /api/v1/assets/groups/{id}", protected(http.HandlerFunc(a.deleteLibraryGroup)))
	mux.Handle("PUT /api/v1/assets/{id}/group", protected(http.HandlerFunc(a.assignLibraryGroup)))
	mux.Handle("POST /api/v1/assets", protected(http.HandlerFunc(a.createLibraryAsset)))
	if a.deps.VoiceLinks != nil && a.deps.AssetLibrary != nil && a.deps.Media != nil {
		mux.Handle("POST /api/v1/voice-links", protected(http.HandlerFunc(a.createVoiceLink)))
		mux.Handle("GET /api/v1/voice-links/{id}", protected(http.HandlerFunc(a.getVoiceLink)))
		mux.HandleFunc("POST /api/v1/voice-capture/open", a.phoneOpen)
		mux.HandleFunc("POST /api/v1/voice-capture/upload", a.phoneUpload)
		mux.HandleFunc("POST /api/v1/voice-capture/finish", a.phoneFinish)
	}
	mux.Handle("PATCH /api/v1/assets/{id}", protected(http.HandlerFunc(a.relabelLibraryAsset)))
	mux.Handle("POST /api/v1/assets/{id}/consent", protected(http.HandlerFunc(a.consentLibraryAsset)))
	mux.Handle("DELETE /api/v1/assets/{id}", protected(http.HandlerFunc(a.deleteLibraryAsset)))
	mux.Handle("PUT /api/v1/conversations/{id}/editor", protected(http.HandlerFunc(a.conversationEditor)))
	mux.Handle("POST /api/v1/editor/watch", protected(http.HandlerFunc(a.editorWatch)))
	mux.Handle("POST /api/v1/editor/scenes", protected(http.HandlerFunc(a.createScene)))
	mux.Handle("GET /api/v1/editor/scenes/quote", protected(http.HandlerFunc(a.sceneQuote)))
	mux.Handle("POST /api/v1/editor/transcribe", protected(http.HandlerFunc(a.editorTranscribe)))
	mux.Handle("POST /api/v1/editor/assist", protected(http.HandlerFunc(a.editorAssist)))
	mux.Handle("POST /api/v1/storyboard", protected(http.HandlerFunc(a.storyboardWrite)))
	mux.Handle("POST /api/v1/compose/brief", protected(http.HandlerFunc(a.composeBrief)))
	mux.Handle("POST /api/v1/compose/caption", protected(http.HandlerFunc(a.composeCaption)))
	mux.Handle("POST /api/v1/compose/rewrite", protected(http.HandlerFunc(a.composeRewrite)))
	mux.Handle("GET /api/v1/compose/edit/quote", protected(http.HandlerFunc(a.composeEditQuote)))
	mux.Handle("POST /api/v1/compose/edit", protected(http.HandlerFunc(a.composeEdit)))
	mux.Handle("POST /api/v1/voiceover", protected(http.HandlerFunc(a.createVoiceover)))
	mux.Handle("POST /api/v1/voiceover/{id}/adopt", protected(http.HandlerFunc(a.adoptVoiceover)))
	mux.Handle("POST /api/v1/editor/music", protected(http.HandlerFunc(a.createMusic)))
	mux.Handle("POST /api/v1/editor/music/{id}/adopt", protected(http.HandlerFunc(a.adoptMusic)))
	mux.Handle("GET /api/v1/memory", protected(http.HandlerFunc(a.memorySettings)))
	mux.Handle("POST /api/v1/memory", protected(http.HandlerFunc(a.addMemory)))
	mux.Handle("DELETE /api/v1/memory/{id}", protected(http.HandlerFunc(a.deleteMemory)))
	mux.Handle("PUT /api/v1/memory/enabled", protected(http.HandlerFunc(a.setMemoryEnabled)))
	mux.Handle("GET /api/v1/editor/projects", protected(revalidated(http.HandlerFunc(a.listEditorProjects))))
	mux.Handle("POST /api/v1/editor/projects", protected(http.HandlerFunc(a.createEditorProject)))
	mux.Handle("GET /api/v1/editor/projects/{id}", protected(http.HandlerFunc(a.getEditorProject)))
	mux.Handle("PUT /api/v1/editor/projects/{id}", protected(http.HandlerFunc(a.saveEditorProject)))
	mux.Handle("DELETE /api/v1/editor/projects/{id}", protected(http.HandlerFunc(a.deleteEditorProject)))
	mux.Handle("PUT /api/v1/editor/projects/{id}/poster", protected(http.HandlerFunc(a.saveEditorPoster)))
	mux.Handle("GET /api/v1/editor/projects/{id}/poster", protected(http.HandlerFunc(a.getEditorPoster)))
	mux.Handle("GET /api/v1/library", protected(revalidated(http.HandlerFunc(a.listLibrary))))
	mux.Handle("POST /api/v1/library/{id}/adopt", protected(http.HandlerFunc(a.adoptLibraryVideo)))
	mux.Handle("DELETE /api/v1/library/{id}", protected(http.HandlerFunc(a.deleteLibraryVideo)))
	mux.Handle("GET /api/v1/posts", protected(revalidated(http.HandlerFunc(a.listPosts))))
	mux.Handle("POST /api/v1/posts", protected(http.HandlerFunc(a.createPost)))
	mux.Handle("POST /api/v1/posts/{id}/cancel", protected(http.HandlerFunc(a.cancelPost)))
	mux.Handle("POST /api/v1/posts/{id}/retry", protected(http.HandlerFunc(a.retryPost)))
	mux.Handle("PUT /api/v1/posts/{id}", protected(http.HandlerFunc(a.reschedulePost)))
	mux.Handle("GET /api/v1/post-metrics", protected(revalidated(http.HandlerFunc(a.getRecentMetrics))))
	mux.Handle("GET /api/v1/posts/{id}/metrics", protected(http.HandlerFunc(a.getPostMetrics)))
	mux.Handle("GET /api/v1/insights/slots", protected(http.HandlerFunc(a.getInsightSlots)))
	mux.Handle("GET /api/v1/social", protected(revalidated(http.HandlerFunc(a.listSocial))))
	mux.Handle("POST /api/v1/social/{platform}/connect", protected(http.HandlerFunc(a.connectSocial)))
	mux.Handle("DELETE /api/v1/social/{platform}", protected(http.HandlerFunc(a.disconnectSocial)))
	mux.Handle("GET /api/v1/social/callback/{platform}", http.HandlerFunc(a.socialCallback))
	mux.Handle("POST /api/v1/media", protected(http.HandlerFunc(a.requestMediaUpload)))
	mux.Handle("POST /api/v1/media/{id}/confirm", protected(http.HandlerFunc(a.confirmMedia)))
	mux.Handle("GET /api/v1/media/{id}/url", protected(http.HandlerFunc(a.mediaViewURL)))
	mux.Handle("POST /api/v1/media/urls", protected(http.HandlerFunc(a.mediaViewURLs)))
	mux.Handle("POST /api/v1/conversations", protected(http.HandlerFunc(a.createConversation)))
	mux.Handle("GET /api/v1/conversations", protected(revalidated(http.HandlerFunc(a.listConversations))))
	mux.Handle("GET /api/v1/conversations/{id}", protected(http.HandlerFunc(a.getConversation)))
	mux.Handle("PATCH /api/v1/conversations/{id}", protected(http.HandlerFunc(a.renameConversation)))
	mux.Handle("DELETE /api/v1/conversations/{id}", protected(http.HandlerFunc(a.archiveConversation)))
	mux.Handle("POST /api/v1/conversations/{id}/messages", protected(http.HandlerFunc(a.sendMessage)))
	mux.Handle("GET /api/v1/credits", protected(revalidated(http.HandlerFunc(a.myCredits))))
	mux.Handle("GET /api/v1/credits/prices", protected(http.HandlerFunc(a.listMyPrices)))
	mux.Handle("GET /api/v1/admin/credits/prices", protected(a.requireAdmin(a.listPrices)))
	mux.Handle("PUT /api/v1/admin/credits/prices/{action}", protected(a.requireAdmin(a.updatePrice)))
	mux.Handle("GET /api/v1/admin/credits/settings", protected(a.requireAdmin(a.listCreditSettings)))
	mux.Handle("PUT /api/v1/admin/credits/settings/{key}", protected(a.requireAdmin(a.updateCreditSetting)))
	mux.Handle("GET /api/v1/admin/credits/usage", protected(a.requireAdmin(a.creditUsage)))
	mux.Handle("GET /api/v1/admin/spend", protected(a.requireAdmin(a.adminSpend)))
	mux.Handle("GET /api/v1/admin/users/segments", protected(a.requireAdmin(a.userSegments)))
	mux.Handle("GET /api/v1/admin/users", protected(a.requireAdmin(a.findCreditUsers)))
	mux.Handle("GET /api/v1/admin/users/{id}", protected(a.requireAdmin(a.adminUserDetail)))
	mux.Handle("GET /api/v1/admin/users/{id}/credits", protected(a.requireAdmin(a.userLedger)))
	mux.Handle("PUT /api/v1/admin/users/{id}/suspension", protected(a.requireAdmin(a.setUserSuspension)))
	mux.Handle("POST /api/v1/admin/users/{id}/credits", protected(a.requireAdmin(a.adjustCredits)))
	mux.Handle("PATCH /api/v1/me", protected(http.HandlerFunc(a.renameMe)))
	mux.Handle("DELETE /api/v1/me", protected(http.HandlerFunc(a.deleteMe)))
	mux.Handle("GET /api/v1/usage", protected(revalidated(http.HandlerFunc(a.myUsage))))
	mux.Handle("PUT /api/v1/usage/overage", protected(http.HandlerFunc(a.setOverage)))
	mux.Handle("POST /api/v1/subscription/checkout", protected(http.HandlerFunc(a.subscribe)))
	mux.Handle("POST /api/v1/subscription/portal", protected(http.HandlerFunc(a.billingPortal)))
	mux.Handle("POST /api/v1/credits/checkout", protected(http.HandlerFunc(a.checkout)))
	mux.Handle("GET /api/v1/credits/payments", protected(revalidated(http.HandlerFunc(a.myPayments))))
	mux.Handle("GET /api/v1/subscription/payments", protected(revalidated(http.HandlerFunc(a.myPlanPayments))))
	mux.Handle("GET /api/v1/admin/plans", protected(a.requireAdmin(a.adminPlans)))
	mux.Handle("PUT /api/v1/admin/plans/{id}", protected(a.requireAdmin(a.savePlan)))
	mux.Handle("GET /api/v1/admin/packs", protected(a.requireAdmin(a.adminPacks)))
	mux.Handle("POST /api/v1/admin/packs", protected(a.requireAdmin(a.savePack)))
	mux.Handle("PUT /api/v1/admin/packs/{id}", protected(a.requireAdmin(a.savePack)))
	mux.Handle("DELETE /api/v1/admin/packs/{id}", protected(a.requireAdmin(a.deletePack)))
	mux.Handle("GET /api/v1/admin/billing", protected(a.requireAdmin(a.billingOverview)))
	mux.Handle("GET /api/v1/admin/billing/history", protected(a.requireAdmin(a.billingRevenueHistory)))
	mux.Handle("GET /api/v1/admin/email", protected(a.requireAdmin(a.getEmailFrom)))
	mux.Handle("PUT /api/v1/admin/email", protected(a.requireAdmin(a.setEmailFrom)))
	mux.Handle("GET /api/v1/admin/setup", protected(a.requireAdmin(a.setup)))
	mux.Handle("GET /api/v1/admin/providers", protected(a.requireAdmin(a.listProviders)))
	mux.Handle("PUT /api/v1/admin/providers/{name}", protected(a.requireAdmin(a.setProvider)))
	mux.Handle("DELETE /api/v1/admin/providers/{name}", protected(a.requireAdmin(a.clearProvider)))
	mux.Handle("POST /api/v1/videos/live-avatar", protected(http.HandlerFunc(a.createLiveAvatarVideo)))
	mux.Handle("POST /api/v1/videos/live-avatar/script", protected(http.HandlerFunc(a.draftLiveAvatarScript)))
	mux.Handle("POST /api/v1/videos/conversation", protected(http.HandlerFunc(a.createConversationVideo)))
	mux.Handle("GET /api/v1/videos/live-avatar/quote", protected(http.HandlerFunc(a.quoteLiveAvatar)))
	mux.Handle("POST /api/v1/discover", protected(http.HandlerFunc(a.createDiscovery)))
	mux.Handle("GET /api/v1/discover/{id}", protected(http.HandlerFunc(a.getDiscovery)))
	mux.Handle("GET /api/v1/discover/{id}/videos", protected(http.HandlerFunc(a.listDiscoveryVideos)))
	mux.Handle("POST /api/v1/analyses", protected(http.HandlerFunc(a.submitAnalysis)))
	mux.Handle("POST /api/v1/analyses/previews", protected(http.HandlerFunc(a.submitAnalysisPreview)))
	mux.Handle("GET /api/v1/workflows/{id}", protected(http.HandlerFunc(a.getWorkflow)))
	mux.Handle("POST /api/v1/workflows/{id}/approve", protected(http.HandlerFunc(a.approveWorkflow)))
	mux.Handle("POST /api/v1/workflows/{id}/start", protected(http.HandlerFunc(a.startWorkflow)))
	mux.Handle("POST /api/v1/workflows/{id}/cancel", protected(http.HandlerFunc(a.cancelWorkflow)))

	return a.withCrashReports(withRecover(withLogging(jsonRouting(mux))))
}

// jsonRouting makes the mux's own 404 and 405 answers follow the API error format.
func jsonRouting(mux *http.ServeMux) http.Handler {
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		handler, pattern := mux.Handler(r)
		if pattern != "" {
			mux.ServeHTTP(w, r) // ServeHTTP, not handler, so path values are populated
			return
		}
		probe := discardWriter{header: http.Header{}}
		handler.ServeHTTP(probe, r)
		if allow := probe.header.Get("Allow"); allow != "" {
			w.Header().Set("Allow", allow)
			writeError(w, http.StatusMethodNotAllowed, "method_not_allowed", "that cannot be done here")
			return
		}
		writeError(w, http.StatusNotFound, "not_found", "that page does not exist")
	})
}

// discardWriter captures only the headers the mux sets on a routing failure.
type discardWriter struct{ header http.Header }

func (d discardWriter) Header() http.Header       { return d.header }
func (discardWriter) Write(p []byte) (int, error) { return len(p), nil }
func (discardWriter) WriteHeader(int)             {}
