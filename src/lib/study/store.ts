/** Database collections owned by the study feature. */
import { client } from "@/lib/db";
import type { CardType, Graded, Sheet } from "./types";

export interface Card {
  _id: string; userId: string; nodeId: string; type: CardType;
  question: string; answer: string; choices?: string[];
  stage: number; due: Date | null; createdAt: Date;
  current: boolean; // part of the latest set of its type, the one Practice shows
  result?: Graded; // last answer's outcome
}
export interface Summary { _id: string; hash: string; sheet: Sheet }
export interface Usage { _id: string; n: number }

export const store = () => {
  const d = client.db();
  return {
    cards: d.collection<Card>("cards"),
    summaries: d.collection<Summary>("summaries"), // _id = nodeId, shared by everyone who can open the page
    usage: d.collection<Usage>("aiUsage"), // _id = userId:yyyy-mm-dd
  };
};
