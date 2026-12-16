import { describeAction } from "./pricing-catalog";

export function actionName(action: string): string {
  return describeAction(action).name;
}
