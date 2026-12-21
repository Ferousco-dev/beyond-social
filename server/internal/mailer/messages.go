package mailer

import (
	"context"
	"fmt"
	"net/url"
	"strings"

	"github.com/google/uuid"
)

const signoff = "\n\nBeyond Social"

func money(cents int, currency string) string {
	return fmt.Sprintf("%s %.2f", strings.ToUpper(currency), float64(cents)/100)
}

// PackBought thanks someone for buying credits.
func (n *Notifier) PackBought(userID, pack string, credits, cents int, currency string) {
	n.send(userID, letter{
		subject: "Your credits are added",
		heading: "Your credits are in",
		body:    []string{fmt.Sprintf("Thank you. %d credits from the %s pack (%s) are now in your account.", credits, pack, money(cents, currency))},
		button:  "See your balance",
		path:    "/dashboard/settings/billing",
	})
}

// ProStarted welcomes a new paid member.
func (n *Notifier) ProStarted(userID string) {
	n.send(userID, letter{
		subject: "Your plan is active",
		heading: "Your plan is active",
		body:    []string{"Your plan is active and its credits are added to your balance each month.", "Everything that needs a paid plan is now unlocked."},
		button:  "See your credits",
		path:    "/dashboard/settings/billing",
	})
}

// PaymentFailed tells a paid member their renewal did not go through.
func (n *Notifier) PaymentFailed(userID string) {
	n.send(userID, letter{
		subject: "We could not renew your plan",
		heading: "Your payment did not go through",
		body:    []string{"Your last payment did not go through, so your plan is on hold.", "Update your card to keep it, and we will try again."},
		button:  "Update your card",
		path:    "/dashboard/settings/billing",
	})
}

// ProEnded says a paid plan has finished.
func (n *Notifier) ProEnded(userID string) {
	n.send(userID, letter{
		subject: "Your plan has ended",
		heading: "Your plan has ended",
		body:    []string{"Your account is on the Free plan now. Your work and your credits are safe.", "You can upgrade again whenever you like."},
		button:  "Upgrade",
		path:    "/pricing",
	})
}

// VideoReady tells someone their video finished, when they asked to be told.
func (n *Notifier) VideoReady(userID string) {
	n.send(userID, letter{
		subject: "Your video is ready",
		heading: "Your video is ready",
		body:    []string{"Your video finished generating and is waiting in your projects."},
		button:  "Watch it",
		path:    "/dashboard/projects",
	})
}

// ProjectReady tells someone a long video is finished, with a link straight to its project.
func (n *Notifier) ProjectReady(userID, projectID string) {
	n.send(userID, letter{
		subject: "Your video is ready",
		heading: "Your video is ready",
		body:    []string{"Every part of your video is made and on its timeline."},
		button:  "Open it",
		path:    projectPath(projectID),
	})
}

// ProjectFailed tells someone a long video could not be finished: what was made is kept, the rest is refunded.
func (n *Notifier) ProjectFailed(userID, projectID string) {
	n.send(userID, letter{
		subject: "Part of your video could not be made",
		heading: "Part of your video could not be made",
		body:    []string{"We tried a few times, but some parts would not come out. The parts that were made are in your project, and the credits for the rest are back in your balance."},
		button:  "Open it",
		path:    projectPath(projectID),
	})
}

// projectPath links to a project in the editor, or to the projects list when the id is not one.
func projectPath(projectID string) string {
	if _, err := uuid.Parse(projectID); err != nil {
		return "/dashboard/projects"
	}
	return "/editor/" + projectID
}

// VideoFailed tells someone their video could not be made and that the credits it held are back.
func (n *Notifier) VideoFailed(userID string) {
	n.send(userID, letter{
		subject: "Your video could not be made",
		heading: "Your video could not be made",
		body:    []string{"Your video could not be finished this time. The credits it used are back in your balance.", "Open the editor to try again."},
		button:  "Try again",
		path:    "/dashboard/projects",
	})
}

// PasswordReset emails a person the link that lets them choose a new password.
// The token is single use; the web page exchanges it when the new password is sent.
func (n *Notifier) PasswordReset(ctx context.Context, to, token string) {
	n.deliver(ctx, to, letter{
		subject: "Reset your Beyond Social password",
		heading: "Reset your password",
		body: []string{
			"We got a request to change the password on your Beyond Social account. Tap the button below to pick a new one.",
			"The link can be used once and stops working after an hour. If you did not ask for this, you can ignore this email and your password will not change.",
		},
		button: "Choose a new password",
		path:   "/reset-password?token_hash=" + url.QueryEscape(token),
	})
}
