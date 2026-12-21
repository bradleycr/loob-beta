// The installed `ai` package exposes the React bindings through the `./react`
// export map, which legacy `moduleResolution: "node"` cannot resolve. Point the
// `ai/react` specifier (also mapped in tsconfig `paths`) at the real typings.
declare module 'ai/react' {
  export * from 'ai/react/dist/index';
}
