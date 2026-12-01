import { useState } from "react";
import useSWR, { mutate } from "swr";
import { fetcher, creator, modifier, deleter } from "@/apis/apiClient";
import { TicketActivities, TicketActivitiesData } from "@/types/ticketActivities";

const EMPTY_ACTIVITIES: never[] = [];

/**
 * Hook for fetching ticket activities.
 * 
 * @param initialData - The initial data to be used before SWR fetches fresh data.
 * @param pathKey - The API path key used by SWR to fetch ticket activities data.
 * @returns An object containing the fetched activities, loading state, error state and refetch function.
 */
export const useGetTicketActivities = (initialData: TicketActivities, pathKey: string) => {
  const { data: swrData, error } = useSWR<TicketActivities>(pathKey, fetcher, {
    fallbackData: initialData,
    refreshInterval: initialData ? 3600000 : 0,
    revalidateOnFocus: false,
  });

  const refetch = async () => {
    await mutate(pathKey);
  };
  return { value: swrData || EMPTY_ACTIVITIES, swrLoading: !error && !swrData, error, refetch };
};

/**
 * Hook for creating a new ticket activity.
 *
 * @param pathKey - The API path key used to create a new ticket activity.
 * @returns An object containing the loading state, error state, and the createTicketActivity function.
 */
export const useCreateTicketActivity = (pathKey: string) => {
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<Error | null>(null);

  const createTicketActivity = async (data: object) => {
    setLoading(true);
    setError(null);
    try {
      const response = await creator<TicketActivitiesData, Partial<TicketActivitiesData>>(pathKey, data);
      return response;
    } catch (err) {
      setError(err as Error);
    } finally {
      setLoading(false);
    }
  };
  return { loading, error, createTicketActivity };
};

/**
 * Hook for modifying an existing ticket activity.
 *
 * @param pathKey - The API path key used to modify a ticket activity.
 * @returns An object containing the loading state, error state, and the modifyTicketActivity function.
 */
export const useModifyTicketActivity = (pathKey: string) => {
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<Error | null>(null);

  const modifyTicketActivity = async (
    ticketId: number,
    activityId: number,
    updatedActivityData: Partial<TicketActivitiesData>
  ) => {
    setLoading(true);
    setError(null);
    try {
      const apiPath = `${pathKey}/${ticketId}/${activityId}`;
      const activity = await modifier<TicketActivitiesData, Partial<TicketActivitiesData>>(apiPath, updatedActivityData);
      return activity;
    } catch (err) {
      setError(err as Error);
    } finally {
      setLoading(false);
    }
  };
  return { loading, error, modifyTicketActivity };
};

/**
 * Hook for deleting a ticket activity.
 *
 * @param pathKey - The API path key used to delete a ticket activity.
 * @returns An object containing the delete function, loading state, and error state.
 */
export const useDeleteTicketActivity = (pathKey: string) => {
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<Error | null>(null);

  const deleteTicketActivity = async (activityId: number) => {
    setLoading(true);
    setError(null);
    try {
      const apiPath = `${pathKey}/${activityId}`;
      await deleter(apiPath);
    } catch (err) {
      setError(err as Error);
    } finally {
      setLoading(false);
    }
  };
  return { loading, error, deleteTicketActivity };
};
