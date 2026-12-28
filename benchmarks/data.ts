// The benchmark data, which the server of the page has beside it.
import { LocalFile } from "../src/platform/local-file.ts";

/** Fetches a file of the data and rejects unless the server has it. */
export async function fetchFrom(
  directory: string,
  name: string,
): Promise<Response> {
  const response = await fetch(`${directory}/${name}`);
  if (!response.ok) throw new Error(`${name}: status ${response.status}`);
  return response;
}

/** Downloads a file of the data and gives it as if the user had picked it. */
export async function fetchFile(
  directory: string,
  name: string,
): Promise<LocalFile> {
  const response = await fetchFrom(directory, name);
  return new LocalFile(new File([await response.blob()], name));
}
