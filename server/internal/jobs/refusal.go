package jobs

import "strings"

// What a person is told when the provider refuses what a clip was made from.
// Sending the same thing again gets the same answer, so these are not retried.
const (
	RefusedVoice    = "The voice recording was not accepted. Upload another one, then try again."
	RefusedPhoto    = "A photo was not accepted. Upload another one, then try again."
	RefusedSettings = "The clip was refused. Nothing you uploaded is wrong, so please tell us."
)

// Fault names what has to be changed before a clip can be made.
type Fault string

const (
	FaultVoice Fault = "voice"
	FaultPhoto Fault = "photo"
)

// FaultOf reads the fault from a job's error, or "" when no upload is to blame.
func FaultOf(message string) Fault {
	switch message {
	case RefusedVoice:
		return FaultVoice
	case RefusedPhoto:
		return FaultPhoto
	}
	return ""
}

// Refused reports whether the provider refused the clip itself, so making it
// again unchanged would fail the same way.
func Refused(message string) bool {
	return FaultOf(message) != "" || message == RefusedSettings
}

// RefusalOf turns a provider's reason into one of the messages above, or ""
// when the failure may pass on another try. The reason itself is never shown.
func RefusalOf(reason string) string {
	reason = strings.ToLower(reason)
	if !strings.Contains(reason, "parameter") || !(strings.Contains(reason, "not valid") || strings.Contains(reason, "invalid")) {
		return ""
	}
	switch {
	case strings.Contains(reason, "audio"):
		return RefusedVoice
	case strings.Contains(reason, "image"):
		return RefusedPhoto
	}
	return RefusedSettings
}
