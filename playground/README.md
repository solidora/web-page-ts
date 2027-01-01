# Try @solidora/web-page

- `todo-list.ts`: the application code, a small todo list. It receives a page and never knows which mode is behind it.
- `native.ts`: the production provider, on the page of `index.html`. You are the user.
- `deterministic.ts`: the test provider, on a page in memory. The script is the actor, and the output is the same on every run.
- `long-list.ts`: 1,000 rows, replaced on the spot or with a swap prepared in advance. `swap.ts` runs it on the page of `swap.html`.
- `compat-todo-list.ts`: the same todo list, written with the names of the DOM, through the compat addon. `compat.ts` runs it on the page of `compat.html`, and `compat-deterministic.ts` on a page in memory.

Edit a file, then run it again in the terminal:

```bash
npm run native
npm run swap
npm run compat
npm run deterministic
npm run compat-deterministic
```

The first three open a preview of their page. Stop them with Ctrl+C.
