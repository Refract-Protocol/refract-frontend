import type { Preview, Decorator } from "@storybook/react";
import { Providers } from "../src/app/providers";
import "../src/app/globals.css";
import { getInitialTheme, THEME_STORAGE_KEY } from "../src/hooks/useTheme";

/**
 * Mirror the app's theme wiring (useTheme → data-theme / .dark on <html>).
 * The app no longer uses a React ThemeProvider; it drives the theme through
 * localStorage + matchMedia, so we replicate the same DOM side-effect here
 * instead of wrapping stories in a provider that no longer exists.
 */
const withTheme: Decorator = (Story) => {
  const theme = getInitialTheme();
  document.documentElement.setAttribute("data-theme", theme);
  if (theme === "dark") {
    document.documentElement.classList.add("dark");
  } else {
    document.documentElement.classList.remove("dark");
  }
  return Story();
};

const preview: Preview = {
  decorators: [(Story) => <Providers><Story /></Providers>],
  decorators: [withTheme],
  parameters: {
    controls: {
      matchers: {
        color: /(background|color)$/i,
        date: /Date$/i,
      },
    },
    backgrounds: {
      default: "light",
      values: [
        { name: "light", value: "#ffffff" },
        { name: "dark", value: "#0b0b0f" },
      ],
    },
  },
};

export default preview;
