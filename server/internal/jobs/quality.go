package jobs

// ResultQuality is where a job's result says how its clip fared in the
// quality check, when it was checked and something happened.
const ResultQuality = "quality"

// Quality is what the person is told about a checked clip. Remade says the
// first clip was broken and made again at our cost; Problems are faults still
// in the delivered clip; Refunded says the credits went back because of them.
type Quality struct {
	Remade        bool
	Problems      []string
	FirstProblems []string
	Refunded      bool
}

// Map is the form stored in a job's result.
func (q Quality) Map() map[string]any {
	m := map[string]any{"remade": q.Remade, "refunded": q.Refunded}
	if len(q.Problems) > 0 {
		m["problems"] = q.Problems
	}
	if len(q.FirstProblems) > 0 {
		m["first_problems"] = q.FirstProblems
	}
	return m
}

// QualityRemade says whether the clip was made a second time at our cost.
func (j Job) QualityRemade() bool {
	q, ok := j.Result[ResultQuality].(map[string]any)
	if !ok {
		return false
	}
	remade, _ := q["remade"].(bool)
	return remade
}

// QualityRefunded says whether a finished job's credits go back because its
// clip failed the quality check, even after it was made again.
func (j Job) QualityRefunded() bool {
	q, ok := j.Result[ResultQuality].(map[string]any)
	if !ok {
		return false
	}
	refunded, _ := q["refunded"].(bool)
	return refunded
}
