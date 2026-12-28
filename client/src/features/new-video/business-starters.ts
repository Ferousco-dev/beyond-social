import { type BoxIdea } from "./ideas.ts";

/** A ready-made request: the name on its button, and what pressing it puts in the box. */
export interface Starter extends BoxIdea {
  readonly label: string;
}

type Beats = readonly [label: string, seconds: 15 | 30, opening: string, middle: string, ending: string];

const VOICE = "How I sound: short sentences, warm and sure, like telling a friend. Nothing that sounds like an advert.";
const TRUTH = "Use only what is in my notes and what the photos show. If a price, an offer or an opening time is not there, leave it out.";

/** What an industry must never claim, whatever the idea. */
const NEVER: Readonly<Record<string, string>> = {
  "Health & fitness": "Never promise results or say anything treats a condition.",
  "Finance & insurance": "Never promise returns or tell people what to buy.",
};

const RETAIL = (at: string): readonly Beats[] => [
  ["Shop tour", 30, `I walk into ${at} already talking and go straight to the thing people pick up first. I say what it is before I say hello.`, "I move along the shelves without rushing. At each stop I point at or touch one real thing, say who usually buys it and what they use it for. Keep the one I like most for last.", "I stop beside that last one, look at it and smile. Then I ask people to come in, or to message me if they want me to put one aside."],
  ["Best seller", 15, `I am at ${at}, right beside our best seller. I say the one thing customers always tell me about it, in their own kind of words.`, "I show it the way someone would really use it on an ordinary day. One detail about how it is made, one about how it feels, and one honest word on who it is not for.", "I put it back where people can see it and look up. I say to message me with any question, and that I answer them myself."],
  ["Gift ideas", 30, "I start with the problem everyone has, which is not knowing what to buy for someone they love. I say it with a small laugh, because I have been there too.", `I walk through ${at} and stop at three different things. For each one I name the kind of person it suits and say why they would keep it, not only open it.`, "I hold a hand out towards my own pick and say who I would give it to. Then I ask people to message me and describe the person, and I will help them choose."],
  ["New in", 15, `Something new has just gone up at ${at} and I am standing next to it, a little excited. I say what it is and why I wanted it here.`, "I go close and show two details people would miss if they only saw a picture of it. Then I say what it goes with, using something else that is already here.", "I step back so the whole thing can be seen. I say to come and look at it properly, or to message me and ask me anything about it."],
];

const FOOD = (at: string): readonly Beats[] => [
  ["First visit", 30, `I am at the door of ${at} and I talk as if someone has just walked up, unsure whether to come in. I tell them the first thing I would order.`, "I lead them inside and show where they would sit, what they would notice first and what comes out of the kitchen. Say one thing about each that a regular would know.", "I stop by the best table and tap it. I say this one is good for a first time, and to message me if they want me to keep it for them."],
  ["Signature dish", 15, `I am at ${at} and I start with how our best known dish tastes, before I say its name. One plain sentence that makes people hungry.`, "I say what goes into it and the one step we never skip. Then I say how I eat it myself, and what I would have next to it.", "I look at the dish, then back up, and ask who they would share it with. I say to come by and try it, and tell me honestly what they think."],
  ["A night out", 30, "I ask when they last sat down for a meal with someone and nobody was in a hurry. I wait a beat, as if they are thinking about it.", `I walk slowly through ${at} and describe an evening here from start to finish. Where they would sit, what comes first, what people end up sharing, and how it feels later on.`, "I stop somewhere quiet, lean on the chair and lower my voice a little. I say to bring someone they have been meaning to see, and to message me for a table."],
  ["Why we opened", 30, `I stand where I spend most of my day at ${at} and say the one reason this place exists. No history lesson, only the true reason, said simply.`, "I show the parts that came from that reason. Something on the wall, something on the counter, something on the menu. For each one I say what it means to me.", "I come back to where I started and thank the people who keep coming. I say that if they have never been, I would like to meet them, and to say hello when they do."],
];

const FITNESS = (at: string): readonly Beats[] => [
  ["First session", 30, "I start with what beginners are really worried about, which is being the only one who does not know what to do. I say it kindly, because I hear it all the time.", `I walk through ${at} in the order a new person would see it. Where they come in, where they leave their things, where we start and what we do first. One calm point at each stop.`, "I stop where the first session begins and open my hands. I say they only need to turn up, and to message me so I know to look out for them."],
  ["Common mistake", 15, `I am at ${at} and I name one mistake I see almost everyone make in their first weeks. I say it without making anyone feel silly.`, "I explain why people do it, then show the simple change with my own body, slowly. I say how it should feel when it is right, in words anyone would understand.", "I do it once more, properly, and nod. I say to try it next time, and to message me if it still does not feel right so I can help."],
  ["Look around", 30, `I walk into ${at} already talking and say what I like about it when it is quiet. Then I say why that matters if they are new.`, "I move through the space and stop at the things people use most. For each one I say what it is good for and who tends to like it, never how hard it is.", "I stop in the middle and look around once more. I say to come and see it before they decide anything, and to message me for a time that is quiet."],
  ["Who it suits", 30, "I say straight away that this is not for everyone, and I smile when I say it. Then I say exactly the kind of person it is for.", `I walk through ${at} and describe a normal week for someone like that. When they would come, what we would work on, and how it fits around a job and a family.`, "I sit down or lean on something and talk more quietly. I say that if this sounds like them, message me and tell me what they want to be able to do."],
];

const EDUCATION = (at: string): readonly Beats[] => [
  ["First lesson", 30, `I am at ${at}, getting ready for a lesson, and I look up as if a new student has just come in. I tell them what happens in the first few minutes.`, "I walk through the lesson from start to finish. Where they sit, what we begin with, what I listen for and how I help when somebody is stuck. Use only what can be seen here.", "I pull out a chair and rest a hand on it. I say this one is theirs if they want to try, and to message me so we can find a good day."],
  ["Parent question", 30, "I start with a question parents ask me quietly at the end of a visit. I say it the way they say it, a little worried, and I take it seriously.", `I answer it honestly while I walk through ${at}. One thing I do about it in the lesson, one thing they can do that same evening, and one thing they can stop worrying about.`, "I stop and talk as if they are standing right here. I say no question is too small, and that they can message me about their own child any time."],
  ["Quick tip", 15, `I am at ${at} and I share one small thing that helps my students remember what they learn. I start with the tip itself, not with who I am.`, "I explain why it works in words a child would understand, then give one everyday example. I use my hands to show the steps so it is easy to follow.", "I say it once more in one short sentence and smile. I ask them to try it tonight, then message me and tell me how it went."],
  ["Open day", 30, `I am at ${at} setting things out, and I look up as if they have just arrived. I say the doors open soon and I want them to see it first.`, "I lead them through and give a quick taste of each part. In every place I leave one thing for them to come and find out for themselves, like what the students made.", "I stop by the door and wave them in. I say to message me for the day and time, and to bring the person who would be learning here."],
];

const FINANCE = (at: string): readonly Beats[] => [
  ["One question", 30, `I am at ${at} and I start with the question clients ask me more than any other. I say it in their words, not in ours.`, "I answer it in three plain steps, counting them on my fingers as I walk. No terms people would have to look up, and I say clearly where the answer depends on the person.", "I stop, sit down and slow my voice. I say everyone's situation is different, and to message me theirs so I can explain what applies to them."],
  ["First meeting", 30, "I say that most people put this meeting off because they think they will feel judged. Then I say what really happens, and I say it warmly.", `I walk through ${at} the way a new client would. Where we sit, what I ask first, what they can bring and what they never have to decide on the day.`, "I sit down at the table and leave the other chair open. I say the first talk is only a talk, and to message me when they are ready."],
  ["Common mistake", 15, `I am at ${at} and I name one mistake I often see good, careful people make. I say it kindly, because it is easy to do.`, "I explain how it happens with one everyday example, then say the simple habit that avoids it. I keep it to one idea, so nobody has to write anything down.", "I say that one habit again in a single short sentence. I ask people to check it this week, and to message me if they are not sure about theirs."],
  ["Why I do this", 30, `I stand by the window or the desk at ${at} and say the real reason I do this work. One true sentence, with nothing about awards or numbers.`, "I walk slowly and talk about the kind of person I help and what they are usually carrying when they come in. Then I say what changes for them once it is clear.", "I stop and look up, calm and friendly. I say that if this sounds like them, I would be glad to listen first, and to send me a message."],
];

const MEDIA = (at: string): readonly Beats[] => [
  ["Behind the scenes", 30, `I am inside ${at} where people never get to stand, and I talk as if I am sneaking a friend in. I say what they are about to see.`, "I move through the space and stop at the things that make it all work. For each one I share a small secret about how it is used that people watching would never guess.", "I stop at my favourite spot and lean in a little. I ask what they would like to see next, and say to follow along so they do not miss it."],
  ["What is on", 15, `I am at ${at} and I say what is coming up as if I only just found out myself. The most exciting part goes first.`, "I show where it will happen and describe one moment people will talk about on the way back. Then I say who should come, and who they should bring with them.", "I step back so the whole space can be seen and open my arms to it. I say to message me for the details before the good places go."],
  ["Meet us", 30, `I stand in the middle of ${at} and say what we make in one plain sentence. Then I say why we could not stop ourselves from making it.`, "I walk around and show the parts of this place that say something about us. A piece of kit, a corner, something on the wall. I tell the short story behind each one.", "I sit down where the work happens and slow down. I say that if they like this kind of thing, stay with us, and to say hello in a message."],
  ["How it is made", 30, "I ask if they have ever wondered how something like this gets made. I wait a beat, then I say it starts somewhere much smaller than people think.", `I walk through ${at} in the order the work happens, from the first idea to the last touch. At each stop I say the one thing that can go wrong there.`, "I stop at the end of that path and smile at how long it takes. I ask which part surprised them, and to tell me in a message."],
];

const AGENCY = (at: string): readonly Beats[] => [
  ["One mistake", 15, `I am at ${at} and I name one mistake I see small brands make every week. I say it kindly, because we have all done it.`, "I explain what it costs them with one everyday example, then the simple thing to do instead. I count the steps on my fingers so it is easy to remember.", "I say the fix again in one short sentence. I ask people to try it today, and to message me if they want me to look at theirs."],
  ["How we work", 30, "I say that the first thing clients ask us is what will really happen after they say yes. So I tell them, with nothing dressed up.", `I walk through ${at} and go step by step. What we ask first, what we make, when they see it and when they can change their mind. One plain sentence for each.`, "I stop by the table where we plan and rest a hand on it. I say the first talk is only a talk, and to message me what they are working on."],
  ["Who we help", 30, "I describe one kind of client in detail, what they are good at and what they never have time for. I say it so the right person thinks I mean them.", `I walk through ${at} and say what we take off their hands and what stays theirs. I am honest about the kind of work we turn down, and why.`, "I sit on the edge of the desk and talk more quietly. I say that if that sounded like them, message me one line about their business."],
  ["Quick tip", 15, `I am at ${at} with one tip people can use before they finish their coffee. I start with the tip itself, not with who I am.`, "I show how to do it with one simple example from an ordinary small business. Then I say how they will know it is working, without promising any numbers.", "I nod and say the tip one more time, short. I ask them to try it and message me what changed, because I really do want to know."],
];

const TECH = (at: string): readonly Beats[] => [
  ["The problem", 30, "I start with the small annoying thing our customers used to do by hand every day. I act it out a little, so people who do it feel seen.", `I walk through ${at} and tell what a normal day looks like without that job. I say what our product does in plain words, with no terms people would have to look up.`, "I stop and breathe out, as if the job is done. I say that if they still do it by hand, message me and I will show them the easier way."],
  ["What we do", 15, `I am at ${at} and I explain what we make as if I am telling my own family. One sentence, and no technical words at all.`, "I give one example of a real kind of person using it, from the moment they open it to the moment they are finished. I keep my hands moving to show each step.", "I ask if that made sense and smile. I say that if it did not, tell me in a message which part, and I will explain it better."],
  ["Who it suits", 30, "I say straight away who should not use our product, which people never expect. Then I say exactly who it is made for, and why.", `I walk through ${at} and describe that person's week with it and without it. One thing they stop doing, one thing they start seeing, and one thing that stays the same.`, "I lean on the desk and talk as if to one person. I say to message me how they do it today, and I will tell them honestly if we can help."],
  ["Meet the maker", 30, `I stand at ${at} where the work gets done and say why I started building this. The true reason, in one sentence, even if it is a small one.`, "I walk around and talk about what we got wrong at first and what a customer said that changed it. I show the spot where we worked it out.", "I come back to where I started and thank the people who told us the truth. I ask what we should fix next, and to send it to me."],
];

const ANY = (at: string): readonly Beats[] => [
  ["Look around", 30, `I walk into ${at} already talking and say the one thing people notice first when they come here. No hello and no introduction.`, "I move through the place without rushing. At each stop I touch or point at one real thing and say what it means for the people we help. Keep the best one for last.", "I stop there, look around once more and smile. I ask people to come and see it for themselves, or to message me with any question."],
  ["Common question", 30, `I am at ${at} and I start with the question people ask me more than any other. I say it the way they say it.`, "I answer it honestly while I walk. One thing most people get wrong about it, one thing that is simpler than they think, and one thing they should always ask before they pay anyone.", "I stop and talk as if they are standing right here. I say no question is too small, and that they can message me theirs."],
  ["Quick tip", 15, `I am at ${at} with one tip from my own work that anyone can use today. I start with the tip itself, not with who I am.`, "I explain why it works in plain words and give one everyday example. I use my hands to show the steps, so it is easy to remember later.", "I say the tip once more in one short sentence and nod. I ask them to try it, then message me and tell me how it went."],
  ["Why I do this", 30, `I stand where I spend most of my day at ${at} and say the real reason I do this work. One true sentence, said simply.`, "I walk slowly and show the parts of this place that came from that reason. For each one I say who it helps and what it changes for them.", "I come back to where I started and thank the people who trust me with it. I say that if they are new, I would like to meet them, and to say hello."],
];

const BY_INDUSTRY: Readonly<Record<string, (at: string) => readonly Beats[]>> = {
  "Ecommerce & retail": RETAIL,
  "Hospitality & food": FOOD,
  "Health & fitness": FITNESS,
  Education: EDUCATION,
  "Finance & insurance": FINANCE,
  "Entertainment & media": MEDIA,
  "Marketing agency": AGENCY,
  "Technology & SaaS": TECH,
};

/** Full briefs for a business that is not property. One we do not know gets briefs that suit any business. */
export function businessStarters(industry: string, at: string): Starter[] {
  const truth = [TRUTH, NEVER[industry]].filter(Boolean).join(" ");
  return (BY_INDUSTRY[industry] ?? ANY)(at).map(([label, seconds, opening, middle, ending]) => ({
    label,
    seconds,
    wish: [`Opening: ${opening}`, `Middle: ${middle}`, `Ending: ${ending}`, VOICE, truth].join("\n\n"),
  }));
}
