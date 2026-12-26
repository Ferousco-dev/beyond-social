package config

import (
	"strings"
	"testing"
)

func setEnv(t *testing.T, values map[string]string) {
	t.Helper()
	// Provider credentials are required everywhere; tests opt out explicitly.
	if _, skip := values["NO_PROVIDER_KEYS"]; !skip {
		values = withProviderKeys(values)
	}
	for _, key := range []string{"PORT", "APP_ENV", "LOG_LEVEL", "DATABASE_URL", "SUPABASE_URL", "SUPABASE_JWT_SECRET", "WEBSOCKET_ALLOWED_ORIGINS", "SHUTDOWN_TIMEOUT", "APIFY_API_TOKEN", "KIE_API_KEY", "KIE_WEBHOOK_HMAC_KEY", "PUBLIC_BASE_URL", "SUPABASE_SERVICE_ROLE_KEY", "GEMINI_API_KEY", "GEMINI_MODEL", "E2E_FAKE_PROVIDERS"} {
		t.Setenv(key, values[key])
	}
}

func TestLoadFromEnvDevelopmentDefaults(t *testing.T) {
	setEnv(t, map[string]string{"SUPABASE_URL": "https://abc.supabase.co/"})

	cfg, err := LoadFromEnv()
	if err != nil {
		t.Fatalf("unexpected error: %v", err)
	}
	if cfg.HTTPPort != "8080" || cfg.DatabaseURL != defaultDevDatabaseURL {
		t.Fatalf("unexpected defaults: %+v", cfg)
	}
	if cfg.Issuer() != "https://abc.supabase.co/auth/v1" {
		t.Fatalf("unexpected issuer %q", cfg.Issuer())
	}
	if cfg.JWKSURL() != "https://abc.supabase.co/auth/v1/.well-known/jwks.json" {
		t.Fatalf("unexpected JWKS URL %q", cfg.JWKSURL())
	}
}

func TestLoadFromEnvRejectsInvalidConfig(t *testing.T) {
	cases := map[string]map[string]string{
		"missing supabase url":    {},
		"relative supabase url":   {"SUPABASE_URL": "abc.supabase.co"},
		"bad port":                {"SUPABASE_URL": "https://a.co", "PORT": "99999"},
		"bad env":                 {"SUPABASE_URL": "https://a.co", "APP_ENV": "staging"},
		"wildcard origin":         {"SUPABASE_URL": "https://a.co", "WEBSOCKET_ALLOWED_ORIGINS": "*"},
		"origin with path":        {"SUPABASE_URL": "https://a.co", "WEBSOCKET_ALLOWED_ORIGINS": "https://a.co/app"},
		"prod without database":   {"SUPABASE_URL": "https://a.co", "APP_ENV": "production", "WEBSOCKET_ALLOWED_ORIGINS": "https://a.co"},
		"prod without origins":    {"SUPABASE_URL": "https://a.co", "APP_ENV": "production", "DATABASE_URL": "postgres://x"},
		"prod with http supabase": {"SUPABASE_URL": "http://a.co", "APP_ENV": "production", "DATABASE_URL": "postgres://x", "WEBSOCKET_ALLOWED_ORIGINS": "https://a.co"},
		"bad shutdown timeout":    {"SUPABASE_URL": "https://a.co", "SHUTDOWN_TIMEOUT": "soon"},
	}
	for name, env := range cases {
		t.Run(name, func(t *testing.T) {
			setEnv(t, env)
			if _, err := LoadFromEnv(); err == nil {
				t.Fatal("expected configuration error")
			}
		})
	}
}

func TestLoadFromEnvParsesOrigins(t *testing.T) {
	setEnv(t, map[string]string{
		"SUPABASE_URL":              "https://a.co",
		"WEBSOCKET_ALLOWED_ORIGINS": "http://localhost:3000/, https://app.example.com",
	})
	cfg, err := LoadFromEnv()
	if err != nil {
		t.Fatalf("unexpected error: %v", err)
	}
	if len(cfg.AllowedOrigins) != 2 || cfg.AllowedOrigins[0] != "http://localhost:3000" {
		t.Fatalf("unexpected origins %v", cfg.AllowedOrigins)
	}
}

func withProviderKeys(values map[string]string) map[string]string {
	out := map[string]string{"APIFY_API_TOKEN": "apify-test", "KIE_API_KEY": "kie-test", "SUPABASE_SERVICE_ROLE_KEY": "service-test", "GEMINI_API_KEY": "gemini-test"}
	for k, v := range values {
		out[k] = v
	}
	return out
}

func TestLoadFromEnvProviderKeysAreOptional(t *testing.T) {
	// Provider keys can be pasted in by an admin, so only the service role key
	// is needed to start.
	setEnv(t, map[string]string{"SUPABASE_URL": "https://a.co", "SUPABASE_SERVICE_ROLE_KEY": "s", "NO_PROVIDER_KEYS": "1"})
	cfg, err := LoadFromEnv()
	if err != nil {
		t.Fatalf("unexpected error: %v", err)
	}
	if cfg.APIFYToken != "" || cfg.GeminiAPIKey != "" {
		t.Fatalf("provider keys should be empty: %+v", cfg)
	}
}

func TestLoadFromEnvRequiresServiceRoleKey(t *testing.T) {
	setEnv(t, map[string]string{"SUPABASE_URL": "https://a.co", "NO_PROVIDER_KEYS": "1"})
	if _, err := LoadFromEnv(); err == nil {
		t.Fatal("expected a missing service role key error")
	}
}

func TestKIECallbackURL(t *testing.T) {
	setEnv(t, map[string]string{"SUPABASE_URL": "https://a.co"})
	cfg, err := LoadFromEnv()
	if err != nil || cfg.KIECallbackURL() != "" {
		t.Fatalf("callbacks must be off without PUBLIC_BASE_URL: %q %v", cfg.KIECallbackURL(), err)
	}
	setEnv(t, map[string]string{"SUPABASE_URL": "https://a.co", "PUBLIC_BASE_URL": "https://api.example.com/"})
	cfg, err = LoadFromEnv()
	if err != nil || cfg.KIECallbackURL() != "https://api.example.com/api/v1/callbacks/kie" {
		t.Fatalf("unexpected callback url %q %v", cfg.KIECallbackURL(), err)
	}
	setEnv(t, map[string]string{"SUPABASE_URL": "https://a.co", "PUBLIC_BASE_URL": "not-a-url"})
	if _, err := LoadFromEnv(); err == nil {
		t.Fatal("expected invalid PUBLIC_BASE_URL to be rejected")
	}
}

func TestFakeProvidersAreNeverAllowedInProduction(t *testing.T) {
	setEnv(t, map[string]string{"SUPABASE_URL": "https://a.co", "APP_ENV": "production", "DATABASE_URL": "postgres://u:p@db.example:5432/app?sslmode=require", "E2E_FAKE_PROVIDERS": "http://127.0.0.1:8090"})
	if _, err := LoadFromEnv(); err == nil || !strings.Contains(err.Error(), "E2E_FAKE_PROVIDERS") {
		t.Fatalf("production must refuse fake providers, got %v", err)
	}
}

func TestFakeProvidersLoadForTheTestStack(t *testing.T) {
	setEnv(t, map[string]string{"SUPABASE_URL": "http://127.0.0.1:54321", "E2E_FAKE_PROVIDERS": "http://127.0.0.1:8090/"})
	cfg, err := LoadFromEnv()
	if err != nil {
		t.Fatalf("unexpected error: %v", err)
	}
	if cfg.E2EFakeProviders != "http://127.0.0.1:8090" {
		t.Fatalf("fake providers = %q", cfg.E2EFakeProviders)
	}
	setEnv(t, map[string]string{"SUPABASE_URL": "http://127.0.0.1:54321", "E2E_FAKE_PROVIDERS": "https://api.kie.ai"})
	if _, err := LoadFromEnv(); err == nil {
		t.Fatal("a real https provider address was accepted as the fake")
	}
}

func TestOnlyStorageOnThisMachineOutsideProductionIsReadDirectly(t *testing.T) {
	for _, c := range []struct {
		name string
		cfg  Config
		want string
	}{
		{"this machine", Config{Environment: EnvDevelopment, SupabaseURL: "http://127.0.0.1:54321"}, "http://127.0.0.1:54321"},
		{"production", Config{Environment: EnvProduction, SupabaseURL: "http://127.0.0.1:54321"}, ""},
		{"another machine on the network", Config{Environment: EnvDevelopment, SupabaseURL: "http://192.168.1.5:54321"}, ""},
		{"cloud metadata", Config{Environment: EnvDevelopment, SupabaseURL: "http://169.254.169.254"}, ""},
		{"the hosted project", Config{Environment: EnvDevelopment, SupabaseURL: "https://a.supabase.co"}, ""},
	} {
		if got := c.cfg.LocalStorageURL(); got != c.want {
			t.Errorf("%s: %q, want %q", c.name, got, c.want)
		}
	}
}
