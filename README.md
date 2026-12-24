# Calculus of Music

A class project site for calculus students: hear sine waves, derive the Fourier
sine coefficients, and find out how few sine waves it takes to recognize a real
recording.

## Acknowledgement

This material was originally created by Dr. Pepper Yitong Huang as a Google
Colab notebook. It has been adapted into a user-friendly website with the help
of Claude Code.

## Change the due dates

Open `index.html`, search for `EDIT DUE DATES HERE`, and replace the two lines
that say "Due date to be announced". They appear nowhere else.

## What is in here

| File | What it is |
| --- | --- |
| `index.html` | Front page: guidelines and what to turn in |
| `section-1.html` to `section-6.html` | One page per section |
| `assets/audio/` | The seven mystery clips (see below) |
| `assets/css/style.css` | Colors, fonts, and layout |
| `assets/js/` | Sliders, sound, and graphs |

Text and formulas can be edited directly in the `.html` files. Formulas use
LaTeX between dollar signs, and are typeset by KaTeX, which loads from the web.

## The clips

`clip-1.wav` to `clip-7.wav` hold only the part of each recording that the
notebook uses: five seconds starting at the midpoint, mixed to one channel.
Clip 7 is shorter because the original recording is only 4.4 seconds long. To
swap a clip, replace the file and keep its name.

```
python3 -m http.server 8000
```
