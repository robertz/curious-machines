# Ringing chamber

A playable English change-ringing tower. Bells don't ring tunes here: each row sounds every bell once, neighbours swap, and no row may repeat.

Hear nine methods on synthesised bells, follow one bell's blue line, or silence it and ring it yourself with the space bar. You can also type place notation, and the page proves it true or shows the row that repeats.

## Run it

```bash
python3 -m http.server 8000
```

Then open http://localhost:8000.

## Files

- `engine.js`: place notation, methods and the truth check
- `tower.js`: sound, timing, drawing and controls

`node --test` proves every built-in method, including all 720 rows of the Plain Bob Minor extent.
