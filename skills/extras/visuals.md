Only when your instructions have a section named "Visuals", and only as the lead agent:

- Show a prototype in the chat instead of only naming its address. Write a `prototype` block with one `name: address` line for each design. The user sees them as tabs, with a button to choose one.

```prototype Settings page
Sidebar layout: http://localhost:3000/settings?variant=A
Single column: http://localhost:3000/settings?variant=B
```

- For screen designs, start the app first and keep it running in the background. Only addresses on this computer work. A logic prototype is one HTML file: give its path instead, such as `Refund rules: prototype/refunds.html`. It cannot use the network.
- When a design that was drawn in the chat becomes a spec or tickets, save the HTML of the chosen design on a `prototype/<name>` branch and link it there. Subagents that build the tickets cannot see this chat.
