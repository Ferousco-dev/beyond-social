package httpserver

import (
	"context"
	"net/http"
	"strings"
	"testing"

	"github.com/Ferousco-dev/beyond-social/server/internal/moves"
)

func TestMovementIsDrawnOnlyFromPointsOfAPersonsOwnVideo(t *testing.T) {
	h := newHarness(t, &fakeRepo{}, fakePinger{})
	drawn := 0
	h.deps.Media = fakeMedia{}
	h.deps.DrawMoves = func(context.Context, moves.Track) ([]byte, error) { drawn++; return []byte("mp4"), nil }
	h.rebuild()
	a, b := h.token(t, alice), h.token(t, bob)
	const path = "/api/v1/media/10000000-0000-4000-8000-000000000001/moves"
	frame := "[" + strings.Repeat("500,", 2*moves.Points-1) + "500]"
	good := `{"width":576,"height":1024,"fps":12,"frames":[` + strings.Repeat(frame+",", 35) + frame + `]}`

	for name, c := range map[string]struct {
		token, body string
		want        int
	}{
		"signed out":    {"", good, http.StatusUnauthorized},
		"someone else":  {b, good, http.StatusNotFound},
		"not a reading": {a, `{"width":576,"height":1024,"fps":12,"frames":[[1,2]]}`, http.StatusBadRequest},
		"nobody":        {a, `{"width":576,"height":1024,"fps":12,"frames":[` + strings.Repeat("[],", 35) + `[]]}`, http.StatusUnprocessableEntity},
		"far too big":   {a, `{"width":576,"height":1024,"fps":12,"frames":[` + strings.Repeat(frame+",", 8000) + frame + `]}`, http.StatusRequestEntityTooLarge},
	} {
		if res := send(h, http.MethodPost, path, c.token, c.body); res.Code != c.want {
			t.Errorf("%s: %d %s", name, res.Code, res.Body)
		}
	}
	if drawn != 0 {
		t.Fatalf("%d refused readings were drawn", drawn)
	}
	if res := send(h, http.MethodPost, path, a, good); res.Code != http.StatusOK || drawn != 1 {
		t.Fatalf("%d %s, drawn %d", res.Code, res.Body, drawn)
	}
}
