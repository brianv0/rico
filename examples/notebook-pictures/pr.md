# Notebook: new screenshots and charts in the onboarding walkthrough

A fake PR for trying how [Rico](https://ricorico.dev) shows **pictures that changed in a Jupyter notebook**. Never meant to merge.

`walkthrough/onboarding.ipynb` mixes two kinds of pictures. **Screenshots pasted into markdown cells** travel inside the notebook, as `![…](attachment:signin.png)` in the text and the picture's bytes elsewhere in the same cell. **Charts are cell outputs**, saved in the file below the code that drew them, which the file stores *above* that code.

## What to look at in Rico

- **A screenshot replaced behind the same text** (*1. Signing in*): the text did not change, only the picture's bytes did. It is marked *Changed*; click it to compare the old sign-in page with the new one.
- **A screenshot added inside a sentence** (*3. Inviting the team*), marked *New image*.
- **Charts that went away**: in red, among the outputs of the cell that drew them, under its code (the first output of *In [1]*, the last of *In [4]*, all of *In [5]*).
- **A chart that appeared** (*In [2]*), in green, and **printed text that changed** beside an unchanged chart (*In [3]*).
- **Two cells removed whole**, in red where they were.
- **Screenshots that did not change** are left alone.
- **The review** (six comments): one is on the screenshot's bytes, a line of base64, and sits beside the screenshot.
