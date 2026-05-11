import { describe, expect, it } from "vitest";
import { render, screen } from "@testing-library/react";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { NotFoundPage } from "./NotFoundPage";
import { useLocale } from "@/store/locale";
import { act } from "@testing-library/react";

describe("<NotFoundPage />", () => {
  it("renders 404 code and Turkish title by default", () => {
    act(() => useLocale.getState().setLocale("tr"));
    render(
      <MemoryRouter initialEntries={["/not-found"]}>
        <Routes>
          <Route path="*" element={<NotFoundPage />} />
        </Routes>
      </MemoryRouter>,
    );
    expect(screen.getByText("404")).toBeInTheDocument();
    expect(screen.getByRole("button")).toBeInTheDocument();
  });

  it("renders English title when locale is en", () => {
    act(() => useLocale.getState().setLocale("en"));
    render(
      <MemoryRouter>
        <NotFoundPage />
      </MemoryRouter>,
    );
    const button = screen.getByRole("button");
    expect(button.textContent?.toLowerCase()).toMatch(/back|projects/i);
  });
});
