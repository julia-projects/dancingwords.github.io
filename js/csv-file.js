"use strict";

/** Saves the anagrams as a CSV file, one per row. */
const CsvFile = (() => {
  const FILE_NAME = "dancing-words.csv";

  // Tells Excel that the file is UTF-8, so that letters such as Š and Ж are read correctly.
  const BYTE_ORDER_MARK = "\ufeff";

  /** Needs no quoting, because anagrams contain only letters. */
  function format(header, anagrams) {
    return BYTE_ORDER_MARK + [header, ...anagrams].map((row) => `${row}\r\n`).join("");
  }

  function download(header, anagrams) {
    const url = URL.createObjectURL(new Blob([format(header, anagrams)], { type: "text/csv" }));
    const link = document.createElement("a");
    link.href = url;
    link.download = FILE_NAME;
    link.click();
    // The browser needs the address until the download has started.
    setTimeout(() => URL.revokeObjectURL(url), 10000);
  }

  return { format, download };
})();
