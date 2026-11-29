import { describe, expect, it } from "vitest";
import { describeBook, previewOf } from "@/core/books";

const filler = "The altar of the home is kept by prayer and by the reading of Scripture each day. ".repeat(40);
const book = `# Dedication

To my family, who prayed with me through every season of this long journey of faith and service.

# Preface

This book is written for families who want to pray together again. It shows from Scripture how a home becomes a house of prayer.

# Chapter One: The First Altar

${filler}

# 2. The Fire Kept Burning

${filler}

# About the Author

A minister of the gospel.`;

describe("automatic shop text", () => {
  it("describes the book from its preface and chapter titles", () => {
    const d = describeBook(book);
    expect(d).toContain("families who want to pray together");
    expect(d).toContain("Inside: The First Altar; The Fire Kept Burning.");
    expect(d).not.toContain("Dedication");
  });
  it("starts the free preview at the preface, not the dedication", () => {
    expect(previewOf(book)?.title).toBe("Preface");
  });
  it("gives nothing for an empty manuscript", () => {
    expect(describeBook("")).toBe("");
  });
});
