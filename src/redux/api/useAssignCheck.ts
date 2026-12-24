import { useCallback } from "react";
import { useAppDispatch } from "@/redux/hooks";
import { bookingApi } from "./bookingApi";

export type AssignCheckResult = { warnings: string[]; needsReason?: boolean };

/**
 * Asks the server what assigning a driver would run into. Every call keeps its
 * own subscription until it has its answer, so several trips can be checked at
 * once. (One lazy hook holds a single subscription: each new call dropped the
 * one before it, whose answer then came back empty.) Rejects when there is no
 * answer: a failed check is never "no conflicts".
 */
export const useAssignCheck = () => {
  const dispatch = useAppDispatch();
  return useCallback(
    (args: { id: string; driverId: string }): Promise<AssignCheckResult> =>
      runAssignCheck(dispatch, args),
    [dispatch],
  );
};

export const runAssignCheck = async (
  dispatch: ReturnType<typeof useAppDispatch>,
  args: { id: string; driverId: string },
): Promise<AssignCheckResult> => {
  const request = dispatch(
    bookingApi.endpoints.getAssignCheck.initiate(args, { forceRefetch: true }),
  );
  try {
    const answer = await request.unwrap();
    if (!answer) throw new Error("No answer from the assign check");
    return answer;
  } finally {
    request.unsubscribe();
  }
};
