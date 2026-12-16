package transform

import (
	"reflect"
	"testing"
)

func TestEveryFileOfAKeyedJobIsKept(t *testing.T) {
	p := &Processor{ResultKeys: map[string]string{"music": "audio_url"}}
	got := p.result("music", []string{"https://cdn/1.mp3", "https://cdn/2.mp3"})
	want := map[string]any{"audio_url": "https://cdn/1.mp3", "audio_urls": []string{"https://cdn/1.mp3", "https://cdn/2.mp3"}}
	if !reflect.DeepEqual(got, want) {
		t.Fatalf("%v", got)
	}
}
