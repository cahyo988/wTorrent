import { render, screen } from "@testing-library/react";
import App from "./App";

test("renders app shell without crashing", () => {
  render(<App />);
  expect(screen.getByText("Torrent")).toBeInTheDocument();
});
