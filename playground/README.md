# Try @solidora/web-page

- `todo-list.ts`: the application code, a small todo list. It receives a page and never knows which mode is behind it.
- `native.ts`: the production provider, on the page of `index.html`. You are the user.
- `deterministic.ts`: the test provider, on a page in memory. The script is the actor, and the output is the same on every run.
- `long-list.ts`: 1,000 rows, replaced on the spot or with a swap prepared in advance. `swap.ts` runs it on the page of `swap.html`.

Edit a file, then run it again in the terminal:

```bash
npm run native
npm run swap
npm run deterministic
```

The first two open a preview of their page. Stop them with Ctrl+C.
