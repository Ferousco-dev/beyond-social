package autofill

import (
	"context"
	"fmt"
	"strings"

	"github.com/Ferousco-dev/beyond-social/server/internal/assetlib"
)

// libraryFor reads the person's assets; a library that cannot be read only
// means no assets are suggested.
func (s *Service) libraryFor(ctx context.Context, userID string) ([]assetlib.Asset, []assetlib.Group) {
	if s.library == nil {
		return nil, nil
	}
	assets, err := s.library.List(ctx, userID)
	if err != nil {
		return nil, nil
	}
	groups, _ := s.library.ListGroups(ctx, userID)
	return assets, groups
}

// prompt lists the idea and the library. Only ids, kinds, labels, group names
// and the notes on them are sent: never the files themselves.
func prompt(idea string, assets []assetlib.Asset, groups []assetlib.Group) string {
	var b strings.Builder
	b.WriteString("The person's idea:\n" + idea + "\n\nTheir saved library:\n")
	if len(assets) == 0 {
		b.WriteString("(empty: leave every asset id as \"\")\n")
	}
	names := map[string]string{}
	for _, g := range groups {
		names[g.ID] = g.Name
	}
	for _, a := range assets {
		group := "no group"
		if a.GroupID != nil && names[*a.GroupID] != "" {
			group = "group " + names[*a.GroupID]
		}
		usable := ""
		if a.Kind.NeedsConsent() && a.ConsentAt == nil {
			usable = " (not usable yet: no consent)"
		}
		kind := string(a.Kind)
		if a.FileKind == "video" {
			kind += " video"
		}
		fmt.Fprintf(&b, "- id %s: %s %q, %s%s\n", a.ID, kind, a.Label, group, usable)
	}
	for _, g := range groups {
		if g.About != "" {
			fmt.Fprintf(&b, "Notes on group %s: %q\n", g.Name, g.About)
		}
	}
	b.WriteString("\nAllowed lengths in seconds: 5, 8, 10, 15, 30, 60, 90, 120, 180.\n")
	b.WriteString("Common calls to action: Follow for more; Contact me; Shop now, link in bio; Book a call; Visit our website; Comment below; Send me a DM.\n")
	return b.String()
}
