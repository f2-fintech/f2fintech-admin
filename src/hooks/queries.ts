import useSWR, { mutate } from "swr";
import { fetcher } from "@/apis/apiClient";

const EMPTY_QUERIES_DATA = { results: [] as never[], count: 0, pages: 0 };

export const useGetQueries = (page: number = 1, limit: number = 10, key: string = "get-all-queries") => {
  const fullPath = `${key}?page=${page}&limit=${limit}`;
  const { data: swrData, error, isValidating } = useSWR<any>(fullPath, fetcher, {
    revalidateOnFocus: false,
    dedupingInterval: 1000
  });

  const refetch = async () => {
    return await mutate(fullPath);
  };

  return {
    queriesData: swrData?.data || EMPTY_QUERIES_DATA,
    isLoading: !error && !swrData && isValidating,
    isError: error,
    refetch,
  };
};
