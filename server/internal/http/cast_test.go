package httpserver

import (
	"context"
	"net/http"
	"strings"
	"testing"

	"github.com/Ferousco-dev/beyond-social/server/internal/cast"
)

const castMemberID = "91000000-0000-4000-8000-000000000001"

type fakeCast struct{ owner map[string]string }

func (f *fakeCast) List(_ context.Context, userID string) ([]cast.Member, error) {
	out := []cast.Member{}
	for id, owner := range f.owner {
		if owner == userID {
			out = append(out, cast.Member{ID: id, Name: "Mei", SceneMediaID: "secret-media-id", SceneURL: "https://files.example/scene"})
		}
	}
	return out, nil
}

func (f *fakeCast) Rename(_ context.Context, userID, id, name string) (cast.Member, error) {
	if f.owner[id] != userID {
		return cast.Member{}, cast.ErrNotFound
	}
	if strings.TrimSpace(name) == "" {
		return cast.Member{}, cast.ErrInvalid
	}
	return cast.Member{ID: id, Name: name}, nil
}

func (f *fakeCast) Delete(_ context.Context, userID, id string) error {
	if f.owner[id] != userID {
		return cast.ErrNotFound
	}
	delete(f.owner, id)
	return nil
}

func TestOnlyTheOwnerSeesRenamesAndRemovesTheirCast(t *testing.T) {
	h := newHarness(t, &fakeRepo{}, fakePinger{})
	h.deps.Cast = &fakeCast{owner: map[string]string{castMemberID: alice}}
	h.rebuild()
	mine, theirs := h.token(t, alice), h.token(t, bob)

	if res := h.get("/api/v1/cast", ""); res.Code != http.StatusUnauthorized {
		t.Fatalf("anonymous: %d", res.Code)
	}
	res := h.get("/api/v1/cast", mine)
	if res.Code != http.StatusOK || !strings.Contains(res.Body.String(), `"name":"Mei"`) || strings.Contains(res.Body.String(), "secret-media-id") {
		t.Fatalf("the owner sees their cast without storage ids: %d %s", res.Code, res.Body)
	}
	if res := h.get("/api/v1/cast", theirs); strings.Contains(res.Body.String(), "Mei") {
		t.Fatalf("someone else saw the cast: %s", res.Body)
	}
	if res := send(h, http.MethodPatch, "/api/v1/cast/"+castMemberID, theirs, `{"name":"Stolen"}`); res.Code != http.StatusNotFound {
		t.Fatalf("someone else renamed it: %d", res.Code)
	}
	if res := send(h, http.MethodDelete, "/api/v1/cast/"+castMemberID, theirs, ``); res.Code != http.StatusNotFound {
		t.Fatalf("someone else removed it: %d", res.Code)
	}
	if res := send(h, http.MethodPatch, "/api/v1/cast/"+castMemberID, mine, `{"name":" "}`); res.Code != http.StatusBadRequest {
		t.Fatalf("an empty name: %d", res.Code)
	}
	if res := send(h, http.MethodPatch, "/api/v1/cast/not-a-uuid", mine, `{"name":"x"}`); res.Code != http.StatusBadRequest {
		t.Fatalf("malformed id: %d", res.Code)
	}
	if res := send(h, http.MethodPatch, "/api/v1/cast/"+castMemberID, mine, `{"name":"Mei Lin"}`); res.Code != http.StatusOK {
		t.Fatalf("rename: %d %s", res.Code, res.Body)
	}
	if res := send(h, http.MethodDelete, "/api/v1/cast/"+castMemberID, mine, ``); res.Code != http.StatusNoContent {
		t.Fatalf("remove: %d", res.Code)
	}
}
