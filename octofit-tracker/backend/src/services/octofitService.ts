import mongoose from 'mongoose';
import { Activity, Team, User, Workout } from '../models/index.js';

export async function listActivities() {
  return Activity.find().lean();
}

function isRecord(input: unknown): input is Record<string, unknown> {
  return input !== null && typeof input === 'object' && !Array.isArray(input);
}

function requestError(message: string, status: number) {
  return Object.assign(new Error(message), { status });
}

export async function createActivity(input: unknown) {
  if (!isRecord(input)) throw requestError('Activity input must be an object', 400);

  const { userId, teamId, type, minutes } = input;
  if (typeof userId !== 'string' || !mongoose.isObjectIdOrHexString(userId)) {
    throw requestError('userId must be a valid ID', 400);
  }
  if (typeof teamId !== 'string' || !mongoose.isObjectIdOrHexString(teamId)) {
    throw requestError('teamId must be a valid ID', 400);
  }
  if (typeof type !== 'string' || type.trim().length === 0) {
    throw requestError('type must be a non-empty string', 400);
  }
  if (typeof minutes !== 'number' || !Number.isFinite(minutes) || minutes <= 0) {
    throw requestError('minutes must be a positive number', 400);
  }

  const [userExists, teamExists] = await Promise.all([
    User.exists({ _id: userId }),
    Team.exists({ _id: teamId }),
  ]);
  if (!userExists || !teamExists) throw requestError('User or team not found', 404);

  return Activity.create({
    user: userId,
    team: teamId,
    type,
    minutes,
    points: minutes,
    occurredAt: new Date(),
  });
}

export async function listTeams() {
  return Team.find().lean();
}

export async function createTeam(input: unknown) {
  if (!isRecord(input)) throw requestError('Team input must be an object', 400);

  const { name, mascot } = input;
  const members = input.members ?? [];
  if (typeof name !== 'string' || name.trim().length === 0) {
    throw requestError('name is required', 400);
  }
  if (typeof mascot !== 'string' || mascot.trim().length === 0) {
    throw requestError('mascot is required', 400);
  }
  if (!Array.isArray(members) || !members.every((member: unknown) => typeof member === 'string' && mongoose.isObjectIdOrHexString(member))) {
    throw requestError('members must be an array of valid IDs', 400);
  }

  return Team.create({ name, mascot, members });
}

export async function getLeaderboard() {
  const [teams, activityTotals] = await Promise.all([
    Team.find().select('name').lean(),
    Activity.aggregate<{ _id: mongoose.Types.ObjectId; totalPoints: number }>([
      { $group: { _id: '$team', totalPoints: { $sum: '$points' } } },
    ]),
  ]);
  const totalsByTeam = new Map(activityTotals.map(({ _id, totalPoints }) => [_id.toString(), totalPoints]));

  return teams
    .map(({ _id, name }) => ({
      teamName: name,
      totalPoints: totalsByTeam.get(_id.toString()) ?? 0,
    }))
    .sort((left, right) => right.totalPoints - left.totalPoints)
    .map((team, index) => ({ ...team, rank: index + 1 }));
}

export async function suggestWorkouts(userEmail: string) {
  const user = await User.findOne({ email: userEmail }).lean();
  if (!user) throw requestError('User not found', 404);

  const [workouts, recentActivity] = await Promise.all([
    Workout.find().lean(),
    Activity.findOne({ user: user._id }).sort({ occurredAt: -1 }).lean(),
  ]);
  const normalize = (value: string) => value.trim().toLowerCase();
  const goal = typeof user.fitnessGoal === 'string' ? normalize(user.fitnessGoal) : '';
  const activityType = typeof recentActivity?.type === 'string' ? normalize(recentActivity.type) : '';
  const activityFocus = ['run', 'walk', 'cycle'].includes(activityType) ? 'endurance' : activityType;
  const goalIsAvailable = workouts.some((workout) => normalize(workout.focus) === goal);
  const activityFocusIsAvailable = workouts.some((workout) => normalize(workout.focus) === activityFocus);
  const preferredFocus = goalIsAvailable ? goal : activityFocusIsAvailable ? activityFocus : '';
  const orderedWorkouts = preferredFocus
    ? [
        ...workouts.filter((workout) => normalize(workout.focus) === preferredFocus),
        ...workouts.filter((workout) => normalize(workout.focus) !== preferredFocus),
      ]
    : workouts;

  return orderedWorkouts.map((workout) => {
    const focus = normalize(workout.focus);
    const reason = focus === goal
      ? `Recommended to support your ${user.fitnessGoal} goal.`
      : focus === activityFocus && recentActivity
        ? `Recommended based on your recent ${recentActivity.type} activity.`
        : `Suggested as an alternative for your ${user.fitnessGoal ?? 'fitness'} goal.`;
    return { ...workout, reason };
  });
}

export { User };
