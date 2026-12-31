# DancingWords

A small creative website for making anagrams from floating 3D letters.

Enter up to 10 words, then drag their letters around to form new words. Letters can stand in a row, in a circle or anywhere you drop them, and can be turned to any angle when you allow it in the settings. Or let the program suggest arrangements of all the letters in the workspace in random order. Say yes to the anagrams you like, and they are saved to your list, which you can download as a CSV file.

## Features

- Volumetric letters that float, cast shadows and follow the pointer or a finger
- Free placement: drop letters anywhere, or line them up in a row or circle with one click
- Optional flipping and rotating of letters, also while dragging: with the mouse wheel, the arrow keys or a second finger
- Four styles: metal, fire, water and soap bubble
- Five lighting schemes and nine fonts
- Six languages: English, Slovak, Russian, Ukrainian, Turkish and German
- Layouts for computers and phones

## How to run it

Open `index.html` in a current browser with WebGL 2. There is nothing to install or build.

Your words, saved anagrams and settings stay in your browser's local storage. The site does not send them anywhere.

## How it is made

Plain HTML, CSS and JavaScript without any libraries. The letters are traced from a font, turned into 3D shapes and drawn with WebGL shaders.

To run the tests, use Node.js 22 or newer:

```
node --test "tests/*.test.js"
```

## License

Copyright (C) 2026 Julia Gasanova

DancingWords is free software under the [GNU General Public License, version 3](LICENSE). You may use, change and share it. If you distribute a changed version or a work based on it, you must release that under the same license and make its source code available. It comes without any warranty.

The fonts embedded in `css/fonts.css` are not covered by this license. They remain under the [SIL Open Font License 1.1](css/fonts-license.txt).
