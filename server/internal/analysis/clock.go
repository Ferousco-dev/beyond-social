package analysis

import "math"

// clockSlack is how far past the real end a time may land and still be true.
const clockSlack = 3

// onClock puts right times past the first minute. Gemini often writes 1:05.67
// as 105.67, which would place a scene forty seconds too late. length is the
// real length of the video, or 0 when it is not known; then times are read as
// minutes and seconds only when none of them falls between 60 and 99.
func (r Result) onClock(length float64) Result {
	times := []float64{r.DurationSeconds}
	for _, s := range r.Scenes {
		times = append(times, s.StartSeconds, s.EndSeconds)
	}
	latest, clock := 0.0, true
	for _, t := range times {
		latest = max(latest, t)
		if t > 60 && t < 100 || t >= 100 && math.Mod(t, 100) >= 60 {
			clock = false
		}
	}
	if length > 0 {
		clock = latest > length+clockSlack && fromClock(latest) <= length+clockSlack
	}
	if clock {
		r.DurationSeconds = fromClock(r.DurationSeconds)
		for i := range r.Scenes {
			r.Scenes[i].StartSeconds = fromClock(r.Scenes[i].StartSeconds)
			r.Scenes[i].EndSeconds = max(r.Scenes[i].StartSeconds, fromClock(r.Scenes[i].EndSeconds))
		}
	}
	return r
}

func fromClock(t float64) float64 {
	if t < 100 {
		return t
	}
	return math.Floor(t/100)*60 + math.Mod(t, 100)
}
