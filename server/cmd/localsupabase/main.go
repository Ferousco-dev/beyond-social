// Command localsupabase stands in for Supabase sign-in and file storage on a
// developer's own machine, so the whole product can be tried, sign-up included,
// without the real project, a download or an email. Sign-in codes are shown at
// /mail instead of being sent. It is for local use only: it listens on this
// machine alone and refuses any database whose name does not end in _test.
package main

import (
	"context"
	"flag"
	"log/slog"
	"net"
	"net/http"
	"os"
	"strings"
	"time"

	"github.com/jackc/pgx/v5/pgxpool"
)

func main() {
	addr := flag.String("addr", "127.0.0.1:54321", "address to listen on, on this machine only")
	files := flag.String("files", "", "folder uploaded files are kept in")
	flag.Parse()
	if err := run(*addr, *files, os.Getenv("DATABASE_URL"), os.Getenv("SUPABASE_JWT_SECRET"), os.Getenv("SUPABASE_SERVICE_ROLE_KEY")); err != nil {
		slog.Error("local supabase stopped", "error", err)
		os.Exit(1)
	}
}

func run(addr, files, dsn, secret, serviceKey string) error {
	if err := checkLocal(addr, dsn); err != nil {
		return err
	}
	if files == "" || secret == "" || serviceKey == "" {
		return errMissing
	}
	ctx := context.Background()
	pool, err := pgxpool.New(ctx, dsn)
	if err != nil {
		return err
	}
	defer pool.Close()
	if _, err := pool.Exec(ctx, authSchema); err != nil {
		return err
	}
	s := &server{pool: pool, secret: []byte(secret), serviceKey: serviceKey, files: files, issuer: "http://" + addr + "/auth/v1", now: time.Now}
	slog.Info("local supabase listening", "addr", addr, "codes", "http://"+addr+"/mail")
	return (&http.Server{Addr: addr, Handler: s.handler(), ReadHeaderTimeout: 10 * time.Second}).ListenAndServe()
}

// checkLocal refuses anything that is not a throwaway database on this machine.
func checkLocal(addr, dsn string) error {
	host, _, err := net.SplitHostPort(addr)
	if err != nil || !net.ParseIP(host).IsLoopback() {
		return errNotLoopback
	}
	cfg, err := pgxpool.ParseConfig(dsn)
	if err != nil {
		return errBadDatabase
	}
	dbHost := cfg.ConnConfig.Host
	local := dbHost == "localhost" || strings.HasPrefix(dbHost, "/") || net.ParseIP(dbHost).IsLoopback()
	if !local || !strings.HasSuffix(cfg.ConnConfig.Database, "_test") {
		return errBadDatabase
	}
	return nil
}
