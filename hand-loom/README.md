# Hand loom

A working loom, seen from the weaver's bench. A weaving draft is really a picture of a loom, so here they are the same drawing: threading at the top, tie-up beside it, treadling down the side, cloth in the corner.

Press treadles (or the number keys), start from one of ten patterns, move threads between shafts, change the tie-up or dye the yarn. Then pull on the cloth to find out whether it is one cloth or two.

## Run it

```bash
python3 -m http.server 8000
```

Then open http://localhost:8000.

## Does it hang together?

A set of threads lifts away if nothing outside it ever passes over it. Draw an arrow from each thread to every thread that passes over it, and the separate pieces of cloth are the strongly connected components of that graph. Threads on the same shaft behave alike, as do picks on the same treadle, so the graph never needs more than sixteen points. The tests compare this with trying every possible set of threads on 1,500 random weaves.

The test assumes a separate shuttle for each layer. One shuttle going round both would join them at the edges.

## Files

- `loom.js`: patterns, sequence parsing and the cloth test
- `bench.js`: drawing and controls
- `loom.test.js`: run with `node --test`
