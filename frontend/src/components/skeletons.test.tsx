import { describe, expect, it } from "vitest";
import { render } from "@testing-library/react";
import {
  CardListSkeleton,
  DataTableSkeleton,
  ProjectsGridSkeleton,
  TableListSkeleton,
} from "./skeletons";

describe("loading skeletons", () => {
  it("ProjectsGridSkeleton renders the requested number of cards", () => {
    const { container } = render(<ProjectsGridSkeleton count={4} />);
    expect(container.querySelectorAll("[class*='p-5']").length).toBe(4);
  });

  it("TableListSkeleton renders the requested number of rows", () => {
    const { container } = render(<TableListSkeleton count={3} />);
    expect(container.children[0]?.children.length).toBe(3);
  });

  it("DataTableSkeleton renders without crashing", () => {
    const { container } = render(<DataTableSkeleton rows={5} columns={4} />);
    expect(container.firstChild).toBeTruthy();
  });

  it("CardListSkeleton renders without crashing", () => {
    const { container } = render(<CardListSkeleton count={2} />);
    expect(container.firstChild).toBeTruthy();
  });
});
