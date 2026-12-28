package autofill

import (
	"context"
	"fmt"
	"strings"
)

type industryKey struct{}

// property is the industry the prompts are written for. Someone who has not
// said what they do is written for the same way.
const property = "Real estate"

// WithIndustry says what kind of business the video is for.
func WithIndustry(ctx context.Context, industry string) context.Context {
	return context.WithValue(ctx, industryKey{}, strings.TrimSpace(industry))
}

// industryFrom is the business to write for, or "" for a property agent.
func industryFrom(ctx context.Context) string {
	industry, _ := ctx.Value(industryKey{}).(string)
	if strings.EqualFold(industry, property) {
		return ""
	}
	return industry
}

// businessLine tells the writer the business. A person can type their own, so
// it goes with their words and never into the rules.
func businessLine(industry string) string {
	if industry == "" {
		return ""
	}
	return fmt.Sprintf("Their business: %s.\n", industry)
}

var (
	anyBusiness = strings.NewReplacer(
		"for a property agent from a sentence or two they wrote. The agent is on camera, showing a home and talking about it like a real viewing.",
		"for a person promoting their own business, from a sentence or two they wrote. They are on camera at their place, showing it and talking about what they do, like they would to a customer standing there. The business is named with their idea: use the words, customers and details that belong to it.",
		"the agent talking to camera", "the person talking to camera",
		"or the best room or view up close", "or the best thing they have to show up close",
		"Show the home by shot 2.", "Show the place, the work or the product by shot 2.",
		"problem (what a buyer or renter wants), product (the home or a room in it), proof (a real detail: light, space, view, location), offer (price, size or viewing details, only when the idea gives them)",
		"problem (what a customer wants), product (what they sell or do), proof (a real detail that can be seen), offer (price, opening times or how to book, only when the idea gives them)",
		"such as a property's size, floor, price and what is nearby. When the video is about that property, build the words from its notes and the names of its rooms. Never use one property's notes for another.",
		"such as what they sell, prices, opening times and where it is. When the video is about that place, build the words from its notes and the names of its photos. Never use one place's notes for another.",
	)
	anyBusinessCaption = strings.NewReplacer(
		"a property agent posts with a short video of a home. Write them the way that agent would type them",
		"a business owner posts with a short video of what they do. The business is named with the video. Write them the way that person would type them",
		"specific ones about the home, the area or the city", "specific ones about the business, the area or the city",
		"the agent did not mention", "the person did not mention",
		"the agent's own words", "the person's own words",
	)
)

func scriptRules(industry string) string {
	if industry == "" {
		return system
	}
	return anyBusiness.Replace(system)
}

func captionRules(industry string) string {
	if industry == "" {
		return captionSystem
	}
	return anyBusinessCaption.Replace(captionSystem)
}
