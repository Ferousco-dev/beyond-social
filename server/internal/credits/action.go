package credits

import (
	"context"

	"github.com/Ferousco-dev/beyond-social/server/internal/generate"
)

// Actions charged one flat price per resource.
const (
	ActionDiscoverySearch = "discovery_search"
	// ActionTalkingSecond prices a second of lip-synced talking video.
	ActionTalkingSecond  = "talking_photo_second"
	ActionEditorAssist   = "editor_assist"
	ActionEditorCaptions = "editor_captions"
	ActionEditorWatch    = "editor_watch"
	ActionStoryboard     = "storyboard"
	ActionChatMessage    = "chat_message"
	// ActionAutofill fills the video form, or rewrites its script for a new length.
	ActionAutofill = "autofill"
	// ActionPostCaption writes the caption for a post.
	ActionPostCaption = "post_caption"
	// ActionScriptWrite writes a talking-avatar script.
	ActionScriptWrite = "script_write"
	// ActionVideoEditSecond prices a second of a person's own video changed by the editing model.
	ActionVideoEditSecond = "video_edit_second"
	// ActionAIMusic prices one request for background music, which makes two tracks.
	ActionAIMusic = "ai_music"
)

// VideoAction is the priced action for a generated clip: speech and ambience cost the
// provider more per second, so a clip with sound has its own price.
// ActionKling4Second prices a second of Kling 4.0 video, sound included.
const ActionKling4Second = "video_generate_k4_second"

func VideoAction(sound bool, engine string) string {
	if engine == generate.EngineKling4 {
		// Kling 4.0 always makes sound, and costs more than Kling 3.0 with it.
		return ActionKling4Second
	}
	if sound {
		return "video_generate_sound_second"
	}
	return "video_generate_second"
}

// ActionBiller charges a flat price for a resource that has its own table
// (a search, an avatar). It implements the Biller interface those packages
// define: reserve when it is accepted, settle when it delivers, refund when not.
type ActionBiller struct {
	svc    *Service
	action string
}

func NewActionBiller(svc *Service, action string) *ActionBiller {
	return &ActionBiller{svc: svc, action: action}
}

func (b *ActionBiller) Reserve(ctx context.Context, userID, discoveryID string) error {
	amount, err := b.svc.Quote(ctx, b.action)
	if err != nil {
		return err
	}
	return b.svc.Reserve(ctx, userID, discoveryID, amount, b.action)
}

func (b *ActionBiller) Close(ctx context.Context, userID, discoveryID string, delivered bool) error {
	if delivered {
		return b.svc.Keep(ctx, userID, discoveryID)
	}
	return b.svc.Refund(ctx, userID, discoveryID, "did not complete")
}
