package jobs

import "testing"

func TestAProvidersRefusalSaysWhichUploadToChange(t *testing.T) {
	cases := map[string]struct {
		message string
		fault   Fault
	}{
		`the parameter audio format specified in the request is not valid for model dreamina-seedance-2-0 in r2v`: {RefusedVoice, FaultVoice},
		"The parameter `image` specified in the request is not valid: image too small":                            {RefusedPhoto, FaultPhoto},
		"the parameter duration specified in the request is not valid":                                            {RefusedSettings, ""},
		"internal error, please try again later":                                                                  {"", ""},
		"":                                                                                                        {"", ""},
	}
	for reason, want := range cases {
		got := RefusalOf(reason)
		if got != want.message || FaultOf(got) != want.fault || Refused(got) != (want.message != "") {
			t.Errorf("%q: %q, fault %q, refused %v", reason, got, FaultOf(got), Refused(got))
		}
	}
}
