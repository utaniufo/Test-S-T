import "@fontsource-variable/roboto-mono";
import { composeToolcraftApp } from "@/toolcraft/runtime/react";

import { newCracks, randomize } from "./actions";
import { appSchema } from "./app-schema";
import { LayersEditor } from "./controls/layers-editor";
import { FillPicker, FormatPicker, ThemePicker } from "./controls/pickers";
import { PaddingEditor } from "./controls/padding-editor";
import { TemplateGallery } from "./controls/template-gallery";
import {
  FILL_PICKER,
  FORMAT_PICKER,
  LAYERS_EDITOR,
  PADDING_EDITOR,
  TEMPLATE_GALLERY,
  THEME_PICKER,
} from "./controls/types";
import { exportFrame } from "./scene/export-frame";
import { SceneCanvas } from "./scene/scene-canvas";

export const appComposition = composeToolcraftApp(appSchema, {
  actions: {
    onPanelAction: ({ action, dispatch }) => {
      if (action.value === "randomize") randomize(dispatch);
      if (action.value === "new-cracks") newCracks(dispatch);
    },
  },
  controls: {
    renderers: {
      [FILL_PICKER]: (props) => <FillPicker {...props} />,
      [FORMAT_PICKER]: (props) => <FormatPicker {...props} />,
      [LAYERS_EDITOR]: (props) => <LayersEditor {...props} />,
      [PADDING_EDITOR]: (props) => <PaddingEditor {...props} />,
      [TEMPLATE_GALLERY]: (props) => <TemplateGallery {...props} />,
      [THEME_PICKER]: (props) => <ThemePicker {...props} />,
    },
  },
  scene: {
    canvasContent: <SceneCanvas />,
    renderDefaultCanvasMedia: false,
    sceneBoundsProvider: ({ state }) => {
      const { width, height } = state.canvas.size;
      return [{ x: -width / 2, y: -height / 2, width, height }];
    },
    rasterFrameRenderer: { baseFileName: "show-and-tell", renderFrame: exportFrame },
  },
});
