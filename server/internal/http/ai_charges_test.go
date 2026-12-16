package httpserver

import (
	"context"
	"net/http"
	"strings"
	"testing"

	"github.com/Ferousco-dev/beyond-social/server/internal/autofill"
	"github.com/Ferousco-dev/beyond-social/server/internal/credits"
)

type fakeAutofill struct{ err error }

func (f fakeAutofill) Fill(context.Context, string, string, int, []string, string) (autofill.Brief, error) {
	return autofill.Brief{Title: "Cake"}, f.err
}

func (f fakeAutofill) Captions(context.Context, string, []string) (map[string]autofill.Post, error) {
	return map[string]autofill.Post{"tiktok": {Text: "Fresh cake"}}, f.err
}

// Every AI action costs credits: filling the form and writing a caption are
// kept when they deliver and refunded when they fail.
func TestFillingTheFormAndWritingACaptionAreChargedAndRefundedOnFailure(t *testing.T) {
	for _, tc := range []struct {
		name, path, body string
		biller           func(*Deps, ResourceBiller)
	}{
		{"autofill", "/api/v1/compose/brief", `{"idea":"a cake promo","seconds":8}`, func(d *Deps, b ResourceBiller) { d.AutofillBiller = b }},
		{"caption", "/api/v1/compose/caption", `{"about":"a cake promo","platforms":["tiktok"]}`, func(d *Deps, b ResourceBiller) { d.CaptionWriteBiller = b }},
	} {
		t.Run(tc.name, func(t *testing.T) {
			h := newHarness(t, &fakeRepo{}, fakePinger{})
			biller := &fakeBiller{}
			h.deps.Autofill = fakeAutofill{}
			tc.biller(&h.deps, biller)
			h.rebuild()
			a := h.token(t, alice)

			if res := send(h, http.MethodPost, tc.path, a, tc.body); res.Code != http.StatusOK {
				t.Fatalf("ok: %d %s", res.Code, res.Body)
			}
			if len(biller.closed) != 1 || !biller.closed[0] {
				t.Fatalf("a delivered answer was not kept: %v", biller.closed)
			}

			h.deps.Autofill = fakeAutofill{err: autofill.ErrUnavailable}
			h.rebuild()
			if res := send(h, http.MethodPost, tc.path, a, tc.body); res.Code != http.StatusBadGateway {
				t.Fatalf("failure: %d", res.Code)
			}
			if len(biller.closed) != 2 || biller.closed[1] {
				t.Fatalf("a failed answer was charged: %v", biller.closed)
			}

			biller.reserveErr = credits.ErrInsufficient
			if res := send(h, http.MethodPost, tc.path, a, tc.body); res.Code < 400 {
				t.Fatalf("an empty balance still got an answer: %d", res.Code)
			}
		})
	}
}

// A brief with files is refused before anything is reserved when the files
// are too many or not ids, and an unreadable file is refunded with its own message.
func TestAttachedFilesAreCheckedAndAnUnreadableOneIsRefunded(t *testing.T) {
	h := newHarness(t, &fakeRepo{}, fakePinger{})
	biller := &fakeBiller{}
	h.deps.Autofill = fakeAutofill{}
	h.deps.AutofillBiller = biller
	h.rebuild()
	a := h.token(t, alice)

	id := "7b0c5c8e-1f53-4f2c-9a55-0b5c2a7f3e11"
	for name, body := range map[string]string{
		"four files": `{"idea":"a cake promo","attachments":["` + id + `","` + id + `","` + id + `","` + id + `"]}`,
		"not an id":  `{"idea":"a cake promo","attachments":["../etc/passwd"]}`,
	} {
		if res := send(h, http.MethodPost, "/api/v1/compose/brief", a, body); res.Code != http.StatusBadRequest {
			t.Fatalf("%s: %d", name, res.Code)
		}
	}
	if len(biller.closed) != 0 {
		t.Fatalf("a refused request reserved credits: %v", biller.closed)
	}

	h.deps.Autofill = fakeAutofill{err: autofill.ErrAttachment}
	h.rebuild()
	res := send(h, http.MethodPost, "/api/v1/compose/brief", a, `{"idea":"a cake promo","attachments":["`+id+`"]}`)
	if res.Code != http.StatusBadRequest || !strings.Contains(res.Body.String(), "invalid_attachment") {
		t.Fatalf("unreadable file: %d %s", res.Code, res.Body)
	}
	if len(biller.closed) != 1 || biller.closed[0] {
		t.Fatalf("an unreadable file was charged: %v", biller.closed)
	}
}

type hookAutofill struct {
	fakeAutofill
	hook *string
}

func (f hookAutofill) Fill(_ context.Context, _, _ string, _ int, _ []string, hook string) (autofill.Brief, error) {
	*f.hook = hook
	return autofill.Brief{Title: "Cake"}, nil
}

func TestTheChosenHookKindReachesTheWriter(t *testing.T) {
	h := newHarness(t, &fakeRepo{}, fakePinger{})
	var got string
	h.deps.Autofill = hookAutofill{hook: &got}
	h.deps.AutofillBiller = &fakeBiller{}
	h.rebuild()
	if res := send(h, http.MethodPost, "/api/v1/compose/brief", h.token(t, alice), `{"idea":"a cake promo","hook_kind":"question"}`); res.Code != http.StatusOK || got != "question" {
		t.Fatalf("hook kind %q, status %d", got, res.Code)
	}
}
