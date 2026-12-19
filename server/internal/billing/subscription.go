package billing

import (
	"context"
	"errors"
	"fmt"
	"time"

	"github.com/Ferousco-dev/beyond-social/server/internal/provider"
)

// ErrAlreadyPro means the user already has an active membership.
var ErrAlreadyPro = errors.New("billing: already subscribed")

// Portal opens Stripe's page for changing a card or cancelling.
func (s *Service) Portal(ctx context.Context, userID string) (string, error) {
	if s.gateway == nil {
		return "", ErrUnavailable
	}
	sub, err := s.store.SubscriptionOf(ctx, userID)
	if err != nil {
		return "", err
	}
	if sub.StripeCustomer == "" {
		return "", ErrNotFound
	}
	url, err := s.gateway.CreatePortal(ctx, sub.StripeCustomer, s.appURL+"/dashboard/usage")
	if provider.Code(err) == provider.CodeNotConfigured {
		return "", ErrUnavailable
	}
	return url, err
}

// stripeStatus maps Stripe's subscription states to ours.
func stripeStatus(status string) string {
	switch status {
	case "active", "trialing", "past_due", "incomplete":
		return status
	case "unpaid":
		return "past_due"
	}
	return "canceled"
}

type subscriptionObject struct {
	ID               string `json:"id"`
	Customer         string `json:"customer"`
	Status           string `json:"status"`
	CurrentPeriodEnd int64  `json:"current_period_end"`
	Metadata         struct {
		UserID   string `json:"user_id"`
		Plan     string `json:"plan"`
		Interval string `json:"interval"`
	} `json:"metadata"`
	Items struct {
		Data []struct {
			CurrentPeriodEnd int64 `json:"current_period_end"`
		} `json:"data"`
	} `json:"items"`
}

// periodEnd reads the end of the paid period. Newer Stripe versions keep it on the item.
func (o subscriptionObject) periodEnd() *time.Time {
	end := o.CurrentPeriodEnd
	if end == 0 && len(o.Items.Data) > 0 {
		end = o.Items.Data[0].CurrentPeriodEnd
	}
	if end == 0 {
		return nil
	}
	t := time.Unix(end, 0).UTC()
	return &t
}

// ended reports whether a message is about a membership already recorded as over.
// Stripe never reopens a cancelled subscription (joining again makes a new one),
// and it retries messages it could not deliver, so anything later about the same
// subscription is an old message arriving late. Acting on it would hand Pro back.
func ended(recorded Subscription, subscriptionID string) bool {
	return recorded.Status == "canceled" && recorded.StripeSubscription != "" && recorded.StripeSubscription == subscriptionID
}

// subscriptionChanged records what Stripe says about a membership.
func (s *Service) subscriptionChanged(ctx context.Context, o subscriptionObject) error {
	userID := o.Metadata.UserID
	if userID == "" {
		found, err := s.store.UserOfSubscription(ctx, o.ID)
		if err != nil {
			return err
		}
		userID = found
	}
	if o.ID == "" || userID == "" {
		return fmt.Errorf("%w: a subscription with no owner", ErrNotFound)
	}
	previous, _ := s.store.SubscriptionOf(ctx, userID)
	// A PayNow member's plan is not a Stripe subscription. Late news about a card
	// subscription they had before must not end or change it.
	if previous.Method == MethodPayNow && previous.activeAt(time.Now()) {
		return nil
	}
	status := stripeStatus(o.Status)
	// Stripe does not promise to deliver messages in order. The end of an old membership must not
	// cancel the new one that replaced it.
	if status == "canceled" && previous.StripeSubscription != "" && o.ID != previous.StripeSubscription &&
		(previous.Status == "active" || previous.Status == "trialing" || previous.Status == "past_due") {
		return nil
	}
	if ended(previous, o.ID) {
		return nil
	}
	if err := s.store.SaveSubscription(ctx, Subscription{
		UserID: userID, Status: status, StripeCustomer: o.Customer, StripeSubscription: o.ID, PeriodEnd: o.periodEnd(),
		Plan: o.Metadata.Plan, Interval: o.Metadata.Interval, Method: MethodCard,
	}); err != nil {
		return err
	}
	if s.notify != nil && status != previous.Status {
		switch {
		case status == "past_due":
			s.notify.PaymentFailed(userID)
		case status == "canceled" && (previous.Status == "active" || previous.Status == "trialing" || previous.Status == "past_due"):
			s.notify.ProEnded(userID)
		}
	}
	return nil
}

// subscriptionStarted records a finished subscription checkout, so Pro starts
// before Stripe's separate subscription message arrives.
func (s *Service) subscriptionStarted(ctx context.Context, userID, customer, subscriptionID, plan, interval string) error {
	if userID == "" || subscriptionID == "" {
		return fmt.Errorf("%w: a subscription checkout with no owner", ErrNotFound)
	}
	previous, _ := s.store.SubscriptionOf(ctx, userID)
	if ended(previous, subscriptionID) {
		return nil
	}
	if err := s.store.SaveSubscription(ctx, Subscription{
		UserID: userID, Status: "active", StripeCustomer: customer, StripeSubscription: subscriptionID,
		Plan: plan, Interval: interval, Method: MethodCard,
	}); err != nil {
		return err
	}
	if s.notify != nil && previous.Status != "active" && previous.Status != "trialing" {
		s.notify.ProStarted(userID)
	}
	return nil
}

type planMetadata struct {
	UserID   string `json:"user_id"`
	Plan     string `json:"plan"`
	Interval string `json:"interval"`
	Credits  string `json:"credits"`
}

type invoiceObject struct {
	ID            string `json:"id"`
	Customer      string `json:"customer"`
	AmountPaid    int    `json:"amount_paid"`
	AmountDue     int    `json:"amount_due"`
	AttemptCount  int    `json:"attempt_count"`
	Currency      string `json:"currency"`
	BillingReason string `json:"billing_reason"`
	PaymentIntent string `json:"payment_intent"`
	// Stripe has moved the subscription's metadata between API versions, so each place is read.
	Parent struct {
		SubscriptionDetails struct {
			Metadata planMetadata `json:"metadata"`
		} `json:"subscription_details"`
	} `json:"parent"`
	SubscriptionDetails struct {
		Metadata planMetadata `json:"metadata"`
	} `json:"subscription_details"`
	Lines struct {
		Data []struct {
			Metadata planMetadata `json:"metadata"`
		} `json:"data"`
	} `json:"lines"`
}

// planMetadata finds the plan our server put on the subscription.
func (o invoiceObject) planMetadata() planMetadata {
	for _, m := range []planMetadata{o.Parent.SubscriptionDetails.Metadata, o.SubscriptionDetails.Metadata} {
		if m.Plan != "" {
			return m
		}
	}
	for _, line := range o.Lines.Data {
		if line.Metadata.Plan != "" {
			return line.Metadata
		}
	}
	return planMetadata{}
}

// invoicePaid records a paid subscription invoice for the revenue view.
func (s *Service) invoicePaid(ctx context.Context, o invoiceObject) error {
	if o.ID == "" || o.Customer == "" || o.AmountPaid <= 0 {
		return nil
	}
	userID, err := s.store.UserOfCustomer(ctx, o.Customer)
	if errors.Is(err, ErrNotFound) {
		// The first invoice can arrive before the checkout message that links the customer to a member.
		userID = o.planMetadata().UserID
		if userID == "" {
			return err
		}
	} else if err != nil {
		return err
	}
	if err := s.store.SaveInvoice(ctx, Invoice{ID: o.ID, UserID: userID, AmountCents: o.AmountPaid, Currency: o.Currency}); err != nil {
		return err
	}
	return s.planInvoicePaid(ctx, o, userID)
}

func (s *Service) invoiceFailed(ctx context.Context, o invoiceObject) error {
	if o.ID == "" || o.Customer == "" || o.AmountDue <= 0 {
		return nil
	}
	userID, err := s.store.UserOfCustomer(ctx, o.Customer)
	if err != nil {
		return err
	}
	return s.store.RecordInvoiceFailure(ctx, Invoice{
		ID: o.ID, UserID: userID, AmountCents: o.AmountDue, Currency: o.Currency, AttemptCount: o.AttemptCount,
	})
}
