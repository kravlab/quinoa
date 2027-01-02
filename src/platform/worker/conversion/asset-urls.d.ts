// What Vite gives for an import with "?url". The types of Vite itself would bring the
// DOM into the project of the Workers (QA-29).
declare module "*?url" {
  const url: string;
  export default url;
}
