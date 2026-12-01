import useSWR, { mutate } from "swr";
import { fetcher } from "@/apis/apiClient";

const EMPTY_LEADS_DATA = { results: [] as never[], count: 0, pages: 0 };

export const useGetLeads = (page: number = 1, limit: number = 10, key: string = "get-all-leads") => {
  const fullPath = `${key}?page=${page}&limit=${limit}`;
  const { data: swrData, error, isValidating } = useSWR<any>(fullPath, fetcher, {
    revalidateOnFocus: false,
    dedupingInterval: 1000
  });

  const refetch = async () => {
    return await mutate(fullPath);
  };

  return {
    leadsData: swrData?.data || EMPTY_LEADS_DATA,
    isLoading: !error && !swrData && isValidating,
    isError: error,
    refetch,
  };
};
