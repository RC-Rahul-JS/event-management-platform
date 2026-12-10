import axios from "axios";
export const api = axios.create({
  baseURL: "/api",
  withCredentials: true,
  headers: { "X-EventFlow-Request": "1" },
  timeout: 7000,
});
export async function fetchStatus(path, expected) {
  try {
    const { data } = await api.get(path);
    if (data?.status !== expected)
      throw new Error("Unexpected service response.");
    return data.status;
  } catch (err) {
    if (!axios.isAxiosError(err)) throw err;
    throw new Error(
      err.response?.data?.error?.message || "Could not reach the service.",
      { cause: err },
    );
  }
}
