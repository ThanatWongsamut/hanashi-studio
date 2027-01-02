# Local ComfyUI workflows

Place your trusted ComfyUI API exports here. Git ignores all files in this folder except this note.

| File | Purpose |
| --- | --- |
| `h3-studio-api.json` | Generate character views or edit a look using one base portrait. |
| `h3-studio-pair-api.json` | Provide the template for native multi-reference edits, single guides and paired compatibility mode. |

For native editing, connect `HANASHI_BASE` and `HANASHI_GUIDE` directly to `images.image_1` and `images.image_2` on the same `MiniMaxH3XImageEncodeLowRAM` or `MiniMaxH3ImageConditioning` node. Only `images.image_2` may consume the guide. Extra connections from its image or mask output keep that workflow in paired mode. Set the encoder prompt to `HANASHI_PROMPT`, disable expansion and use a fixed sampler seed. Studio adds the other guide inputs in memory for each request. The two saved files stay unchanged.

Follow the [MiniMax H3 setup guide](../docs/guide.md#optional-minimax-h3-reference-editing-on-the-rtx-3090) for node titles, prompt placeholders and the GPU connection. Script generation works without either graph.
