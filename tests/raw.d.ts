/** Stylesheets imported as text by the layout tests. */
declare module '*.css?raw' {
  const text: string;
  export default text;
}
