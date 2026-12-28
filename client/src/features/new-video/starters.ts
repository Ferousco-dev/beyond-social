import { type BoxIdea } from "./ideas.ts";

/** A ready-made request: the name on its button, and what pressing it puts in the box. */
export interface Starter extends BoxIdea {
  readonly label: string;
}

/** Ways to start a video of a property, written the way a good request reads, so nobody faces an empty box. */
export function starters(property: string): Starter[] {
  return [
    {
      label: "Home tour",
      seconds: 30,
      wish: `Open with me walking into ${property} and saying what I like most about it. Then go room by room, one good detail in each. End with me inviting people to come and see it.`,
    },
    {
      label: "One room",
      seconds: 15,
      wish: `Open with me already standing in the best room of ${property}. Then show the light, the space and how someone would use it every day. End with me asking who they would bring to see it.`,
    },
    {
      label: "New listing",
      seconds: 30,
      wish: `Open with me saying ${property} has just come up for sale. Then show the rooms that will make people want to view it. End with me telling them to message me for a viewing.`,
    },
    {
      label: "For families",
      seconds: 30,
      wish: `Open with me asking parents what they look for in a home. Then show how ${property} works for a family, from morning to bedtime. End with me offering to show them around.`,
    },
    {
      label: "First-time buyers",
      seconds: 30,
      wish: `Open with a worry first-time buyers often have. Then show what makes ${property} an easy first home to live in. End with me saying they can ask me anything.`,
    },
    {
      label: "Open house",
      seconds: 15,
      wish: `Open with me at ${property} inviting people to the open house. Then give a quick look at the rooms they will see. End with me saying to message me for the day and time.`,
    },
  ];
}

/** Whether the box holds nothing the person wrote: it is empty, or still a starter as it was put there. */
export function isStarter(wish: string, property: string): boolean {
  return wish.trim() === "" || starters(property).some((starter) => starter.wish === wish);
}
