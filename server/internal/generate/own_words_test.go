package generate

import (
	"strings"
	"testing"
)

func TestTheirOwnCameraWordsReplaceOursAndTheRestStays(t *testing.T) {
	job := checkedJob(EngineSeedance2, OnScreenPerson, livingRoom, "She waves.")
	job.Input["filmed_by"], job.Input["camera"], job.Input["manner"] = FilmedBySelf, "Low angle from the floor, @Image 9 {hi}", "Serious, slow, no smile."
	req, err := ParseArgs(job.Input)
	if err != nil {
		t.Fatal(err)
	}
	if err := req.Validate(); err != nil {
		t.Fatal(err)
	}
	shown, err := previewService(EngineSeedance2).Preview(t.Context(), Builder{Pictures: voiced{10}}, "u1", req)
	if err != nil {
		t.Fatal(err)
	}
	for _, want := range []string{"Low angle from the floor, Image 9 hi\n", "Serious, slow, no smile.", "She waves.", "{This is the living room.}", realFootage, personLook, realOnly} {
		if !strings.Contains(shown.Prompt, want) {
			t.Fatalf("missing %q in\n%s", want, shown.Prompt)
		}
	}
	for _, gone := range []string{filmedBySelfFraming, checkedPersonTail, "@Image 9", "{hi}"} {
		if strings.Contains(shown.Prompt, gone) {
			t.Fatalf("%q is still sent", gone)
		}
	}
	if shown.Camera != "Low angle from the floor, Image 9 hi" || shown.Manner != "Serious, slow, no smile." {
		t.Fatalf("shown back as typed: %+v", shown)
	}
}

func TestAPlaceIsFilmedTheWayTheyWroteAndNobodyTalksInIt(t *testing.T) {
	job := checkedJob(EngineSeedance2, OnScreenPlace, livingRoom, "The sofa.")
	req, _ := ParseArgs(job.Input)
	ours, err := previewService(EngineSeedance2).Preview(t.Context(), Builder{Pictures: voiced{10}}, "u1", req)
	if err != nil || ours.Camera != checkedPlaceCamera || ours.Manner != "" {
		t.Fatalf("%+v %v", ours, err)
	}
	req.Camera = "Slow push in from the door."
	theirs, err := previewService(EngineSeedance2).Preview(t.Context(), Builder{Pictures: voiced{10}}, "u1", req)
	if err != nil || !strings.Contains(theirs.Prompt, req.Camera+" "+placeIsReal) || strings.Contains(theirs.Prompt, checkedPlaceCamera) {
		t.Fatalf("%v\n%s", err, theirs.Prompt)
	}
	req.Manner = "Loud."
	if req.Validate() == nil {
		t.Fatal("nobody is seen, so nobody talks a certain way")
	}
	req.Manner, req.Camera = "", strings.Repeat("x", MaxWayRunes+1)
	if req.Validate() == nil {
		t.Fatal("too long")
	}
}

func TestAClipThatCopiesSomeoneElseFilmingIsNeverASelfie(t *testing.T) {
	job := checkedJob(EngineSeedance2, OnScreenPerson, livingRoom, "Full body, the camera walks backwards ahead of them.")
	job.Input["filmed_by"] = FilmedByReference
	req, err := ParseArgs(job.Input)
	if err != nil {
		t.Fatal(err)
	}
	if err := req.Validate(); err != nil {
		t.Fatal(err)
	}
	shown, err := previewService(EngineSeedance2).Preview(t.Context(), Builder{Pictures: voiced{10}}, "u1", req)
	if err != nil || !strings.Contains(shown.Prompt, filmedLikeFraming) || strings.Contains(shown.Prompt, "chest up") {
		t.Fatalf("%v\n%s", err, shown.Prompt)
	}
}

func TestAnAngleNeverChangesWhoHoldsThePhone(t *testing.T) {
	for by, holds := range map[string]string{FilmedBySelf: selfHolds, FilmedByOther: otherHolds, FilmedByReference: otherHolds} {
		job := checkedJob(EngineSeedance2, OnScreenPerson, livingRoom, "She waves.")
		job.Input["filmed_by"], job.Input["camera"], job.Input["manner"] = by, "Handheld phone held above their eyes", "Serious, no smile"
		req, err := ParseArgs(job.Input)
		if err != nil {
			t.Fatal(err)
		}
		shown, err := previewService(EngineSeedance2).Preview(t.Context(), Builder{Pictures: voiced{10}}, "u1", req)
		if err != nil || !strings.Contains(shown.Prompt, holds+" Handheld phone held above their eyes") {
			t.Fatalf("%s: an angle dropped who holds the phone: %v\n%s", by, err, shown.Prompt)
		}
		if !strings.Contains(shown.Prompt, "Serious, no smile. "+realFootage) {
			t.Fatalf("their words run into ours\n%s", shown.Prompt)
		}
	}
}

func TestWhoHoldsThePhoneIsNeverInTheWordsTheyCanChange(t *testing.T) {
	for _, framing := range []string{filmedBySelfFraming, filmedByOtherFraming, filmedLikeFraming, checkedPersonFraming} {
		for _, holds := range []string{"themselves", "Someone else", "own hand", "hands free", "hands are free"} {
			if strings.Contains(framing, holds) {
				t.Errorf("a changed camera would still say who holds the phone: %q", framing)
			}
		}
	}
}
