// Server side of goals: spotting a purchase that looks like a goal.
import { setSetting, planGoals, pendingMatches } from './store';
import { manilaDay } from './core';

// A purchase counts as a goal's when the goal is mostly funded and the price is close to what was planned.
export async function matchGoal(tx) {
  if (tx.type !== 'Expense' || !(tx.amount > 0)) return null;
  const { plan } = await planGoals(null);
  return plan.goals.find((g) => g.saved >= g.price * 0.8 && tx.amount >= g.price * 0.7 && tx.amount <= g.price * 1.15) || null;
}


export async function addMatch(row, goal) {
  const list = (await pendingMatches()).filter((m) => m.row !== row);
  list.push({ row, goal, at: manilaDay() });
  await setSetting('goal_matches', list.slice(-10));
}
