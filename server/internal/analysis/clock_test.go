package analysis

import "testing"

func timed(duration float64, scenes ...Scene) Result {
	return Result{DurationSeconds: duration, Scenes: scenes}
}

// The real reply for a 77 second TikTok: 1:05.67 came back as 105.67.
func TestTimesPastAMinuteWrittenAsAClockArePutRight(t *testing.T) {
	watched := func() Result {
		return timed(116.97, Scene{StartSeconds: 53.67, EndSeconds: 59}, Scene{StartSeconds: 59, EndSeconds: 105.67}, Scene{StartSeconds: 105.67, EndSeconds: 116.97})
	}
	for _, length := range []float64{77.03, 0} {
		got := watched().onClock(length)
		last := got.Scenes[2]
		if got.DurationSeconds < 76.9 || got.DurationSeconds > 77.1 || last.StartSeconds < 65.6 || last.StartSeconds > 65.7 || got.Scenes[0].EndSeconds != 59 {
			t.Fatalf("length %v: %+v", length, got)
		}
	}
}

func TestTrueTimesAreLeftAlone(t *testing.T) {
	long := timed(117, Scene{StartSeconds: 0, EndSeconds: 40}, Scene{StartSeconds: 40, EndSeconds: 105.67})
	if got := long.onClock(117); got.DurationSeconds != 117 || got.Scenes[1].EndSeconds != 105.67 {
		t.Fatalf("a video that really is that long was changed: %+v", got)
	}
	steady := timed(117, Scene{StartSeconds: 40, EndSeconds: 72}, Scene{StartSeconds: 72, EndSeconds: 117})
	if got := steady.onClock(0); got.DurationSeconds != 117 {
		t.Fatalf("times that run through 60 to 99 are plain seconds: %+v", got)
	}
}
