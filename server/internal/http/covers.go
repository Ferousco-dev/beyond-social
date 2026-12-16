package httpserver

import (
	"net/http"

	"github.com/Ferousco-dev/beyond-social/server/internal/discovery"
)

// cover sends a visitor to a saved search cover. Covers sit in private storage,
// so each visit gets a short-lived link; the path is built only from a known
// platform and a checked id.
func (a *App) cover(w http.ResponseWriter, r *http.Request) {
	object, ok := discovery.CoverObject(r.PathValue("platform"), r.PathValue("id"))
	if !ok {
		writeError(w, http.StatusNotFound, "not_found", "we could not find that picture; it may have been deleted, so refresh the page")
		return
	}
	link, err := a.deps.BlogImages.SignedURL(r.Context(), discovery.CoverBucket, object, blogImageLife)
	if err != nil {
		writeError(w, http.StatusNotFound, "not_found", "we could not find that picture; it may have been deleted, so refresh the page")
		return
	}
	w.Header().Set("Cache-Control", blogImageCache)
	http.Redirect(w, r, link, http.StatusFound)
}
