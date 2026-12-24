import type { Preview } from "@storybook/react";
import { Providers } from "../src/app/providers";
import "../src/app/globals.css";

const preview: Preview = {
  decorators: [(Story) => <Providers><Story /></Providers>],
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
