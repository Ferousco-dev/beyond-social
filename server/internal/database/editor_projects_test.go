package database

import (
	"context"
	"encoding/json"
	"errors"
	"testing"

	"github.com/Ferousco-dev/beyond-social/server/internal/editor"
	"github.com/google/uuid"
)

func TestEditorProjectsAreOwnedVersionedAndLimited(t *testing.T) {
	pool := testPool(t)
	ctx := context.Background()
	store := NewEditorStore(pool)
	alice, bob := uuid.NewString(), uuid.NewString()
	for _, id := range []string{alice, bob} {
		if _, err := NewProfileStore(pool).Ensure(ctx, id, id[:8]+"@example.com", "U"); err != nil {
			t.Fatal(err)
		}
	}
	doc := json.RawMessage(`{"tracks":[]}`)
	p, err := store.Create(ctx, alice, "Ad", doc)
	if err != nil || p.Version != 1 {
		t.Fatalf("create: %+v %v", p, err)
	}
	if _, err := store.Get(ctx, bob, p.ID); !errors.Is(err, editor.ErrNotFound) {
		t.Fatalf("a stranger read it: %v", err)
	}
	saved, err := store.Save(ctx, alice, p.ID, "Ad v2", json.RawMessage(`{"tracks":[1]}`), 1)
	if err != nil || saved.Version != 2 || saved.Title != "Ad v2" {
		t.Fatalf("save: %+v %v", saved, err)
	}
	if _, err := store.Save(ctx, alice, p.ID, "Ad", doc, 1); !errors.Is(err, editor.ErrStale) {
		t.Fatalf("a stale save was accepted: %v", err)
	}
	if _, err := store.Save(ctx, bob, p.ID, "Mine", doc, 2); !errors.Is(err, editor.ErrNotFound) {
		t.Fatalf("a stranger saved it: %v", err)
	}
	if list, _ := store.List(ctx, alice, 10); len(list) != 1 {
		t.Fatalf("list = %+v", list)
	}
	if err := store.Delete(ctx, bob, p.ID); !errors.Is(err, editor.ErrNotFound) {
		t.Fatalf("a stranger deleted it: %v", err)
	}
	if err := store.Delete(ctx, alice, p.ID); err != nil {
		t.Fatal(err)
	}
}

func TestEditorProjectPerConversation(t *testing.T) {
	pool := testPool(t)
	ctx := context.Background()
	store := NewEditorStore(pool)
	alice, bob := uuid.NewString(), uuid.NewString()
	for _, id := range []string{alice, bob} {
		if _, err := NewProfileStore(pool).Ensure(ctx, id, id[:8]+"@example.com", "U"); err != nil {
			t.Fatal(err)
		}
	}
	var chat string
	if err := pool.QueryRow(ctx, `insert into public.conversations (user_id, title) values ($1, 'Shoe ad') returning id::text`, alice).Scan(&chat); err != nil {
		t.Fatal(err)
	}
	first, err := store.ForConversation(ctx, alice, chat)
	if err != nil || first.Title != "Shoe ad" || first.ConversationID != chat {
		t.Fatalf("first: %+v %v", first, err)
	}
	again, err := store.ForConversation(ctx, alice, chat)
	if err != nil || again.ID != first.ID {
		t.Fatalf("a second open made another project: %+v %v", again, err)
	}
	if _, err := store.ForConversation(ctx, bob, chat); !errors.Is(err, editor.ErrNotFound) {
		t.Fatalf("someone else opened it: %v", err)
	}
}

func TestEditorProjectLimit(t *testing.T) {
	pool := testPool(t)
	ctx := context.Background()
	store := NewEditorStore(pool)
	user := uuid.NewString()
	if _, err := NewProfileStore(pool).Ensure(ctx, user, user[:8]+"@example.com", "U"); err != nil {
		t.Fatal(err)
	}
	if _, err := pool.Exec(ctx, `insert into public.editor_projects (user_id) select $1 from generate_series(1, $2)`, user, editor.MaxProjects); err != nil {
		t.Fatal(err)
	}
	if _, err := store.Create(ctx, user, "One too many", json.RawMessage(`{}`)); !errors.Is(err, editor.ErrLimit) {
		t.Fatalf("limit not enforced: %v", err)
	}
}

func TestChatContextReturnsTheChatsRecentMessagesInOrder(t *testing.T) {
	pool := testPool(t)
	ctx := context.Background()
	store := NewEditorStore(pool)
	alice, bob := uuid.NewString(), uuid.NewString()
	for _, id := range []string{alice, bob} {
		if _, err := NewProfileStore(pool).Ensure(ctx, id, id[:8]+"@example.com", "U"); err != nil {
			t.Fatal(err)
		}
	}
	var chat string
	if err := pool.QueryRow(ctx, `insert into public.conversations (user_id, title) values ($1, 'Ad') returning id::text`, alice).Scan(&chat); err != nil {
		t.Fatal(err)
	}
	for i, m := range []struct{ role, text string }{{"user", "make a shoe ad"}, {"assistant", "here is a script"}} {
		if _, err := pool.Exec(ctx, `insert into public.messages (conversation_id, user_id, role, content, created_at) values ($1, $2, $3, $4, now() + $5 * interval '1 second')`, chat, alice, m.role, m.text, i); err != nil {
			t.Fatal(err)
		}
	}
	project, err := store.ForConversation(ctx, alice, chat)
	if err != nil {
		t.Fatal(err)
	}
	got, err := store.ChatContext(ctx, alice, project.ID)
	if err != nil || got != "user: make a shoe ad\nassistant: here is a script" {
		t.Fatalf("context = %q err=%v", got, err)
	}
	if other, _ := store.ChatContext(ctx, bob, project.ID); other != "" {
		t.Fatalf("a stranger read the chat: %q", other)
	}
}

func TestEditorProjectListSaysWhichHoldAVideo(t *testing.T) {
	pool := testPool(t)
	ctx := context.Background()
	store := NewEditorStore(pool)
	user := uuid.NewString()
	if _, err := NewProfileStore(pool).Ensure(ctx, user, user[:8]+"@example.com", "U"); err != nil {
		t.Fatal(err)
	}
	empty, err := store.Create(ctx, user, "Empty", json.RawMessage(`{"tracks":[{"id":"t1","kind":"text","items":[{"kind":"text"}]}]}`))
	if err != nil {
		t.Fatal(err)
	}
	made, err := store.Create(ctx, user, "Made", json.RawMessage(`{"tracks":[{"id":"v1","kind":"video","items":[{"kind":"video","src":"media:x"}]}]}`))
	if err != nil {
		t.Fatal(err)
	}
	list, err := store.List(ctx, user, 10)
	if err != nil {
		t.Fatal(err)
	}
	got := map[string]bool{}
	for _, item := range list {
		got[item.ID] = item.HasVideo
	}
	if got[empty.ID] || !got[made.ID] {
		t.Fatalf("has_video = %+v, want only %s", got, made.ID)
	}
}

func TestAProjectPictureIsNotAnEdit(t *testing.T) {
	pool := testPool(t)
	ctx := context.Background()
	store := NewEditorStore(pool)
	alice, mallory := uuid.NewString(), uuid.NewString()
	for _, id := range []string{alice, mallory} {
		if _, err := NewProfileStore(pool).Ensure(ctx, id, id[:8]+"@example.com", "U"); err != nil {
			t.Fatal(err)
		}
	}
	p, err := store.Create(ctx, alice, "Ad", json.RawMessage(`{}`))
	if err != nil {
		t.Fatal(err)
	}
	if _, err := store.Poster(ctx, alice, p.ID); !errors.Is(err, editor.ErrNotFound) {
		t.Fatalf("no picture yet: %v", err)
	}
	jpeg := []byte{0xFF, 0xD8, 0xFF, 0xE0}
	if err := store.SetPoster(ctx, mallory, p.ID, jpeg); !errors.Is(err, editor.ErrNotFound) {
		t.Fatalf("someone else sets it: %v", err)
	}
	if err := store.SetPoster(ctx, alice, p.ID, jpeg); err != nil {
		t.Fatal(err)
	}
	if got, err := store.Poster(ctx, alice, p.ID); err != nil || len(got) != 4 {
		t.Fatalf("read back: %v %v", got, err)
	}
	if _, err := store.Poster(ctx, mallory, p.ID); !errors.Is(err, editor.ErrNotFound) {
		t.Fatalf("someone else reads it: %v", err)
	}
	if _, err := store.Save(ctx, alice, p.ID, "Ad", json.RawMessage(`{}`), p.Version); err != nil {
		t.Fatalf("a save after the picture must not conflict: %v", err)
	}
	list, _ := store.List(ctx, alice, 10)
	if len(list) != 1 || !list[0].HasPoster {
		t.Fatalf("the list says it has a picture: %+v", list)
	}
}
