import { useState } from "react";
import { clippyApi } from "../clippyApi";
import { useSharedState } from "../contexts/SharedStateContext";
import { Checkbox } from "./Checkbox";

export const SettingsAdvanced: React.FC = () => {
  const { settings } = useSharedState();
  const [visionUrl, setVisionUrl] = useState(settings.visionServerUrl || "");
  const [visionModel, setVisionModel] = useState(settings.visionModel || "");

  return (
    <div>
      <fieldset>
        <legend>Image Understanding</legend>
        <p>
          Clippy's built-in models can't see images. When you attach one, Clippy
          sends the chat to a vision model on a local server that speaks the
          OpenAI API, such as Ollama (<code>ollama pull gemma3:4b</code>) or
          llama.cpp's <code>llama-server</code>. Nothing leaves your computer.
        </p>
        <div className="field-row-stacked">
          <label htmlFor="visionServerUrl">Server address</label>
          <input
            id="visionServerUrl"
            type="text"
            value={visionUrl}
            onChange={(e) => setVisionUrl(e.target.value)}
            onBlur={() =>
              clippyApi.setState("settings.visionServerUrl", visionUrl.trim())
            }
          />
        </div>
        <div className="field-row-stacked">
          <label htmlFor="visionModel">Vision model name</label>
          <input
            id="visionModel"
            type="text"
            value={visionModel}
            onChange={(e) => setVisionModel(e.target.value)}
            onBlur={() =>
              clippyApi.setState("settings.visionModel", visionModel.trim())
            }
          />
        </div>
      </fieldset>
      <fieldset>
        <legend>Automatic Updates</legend>
        <Checkbox
          id="autoUpdates"
          label="Automatically keep Clippy up to date"
          checked={!settings.disableAutoUpdate}
          onChange={(checked) => {
            clippyApi.setState("settings.disableAutoUpdate", !checked);
          }}
        />

        <button
          style={{ marginTop: "10px" }}
          onClick={() => clippyApi.checkForUpdates()}
        >
          Check for Updates
        </button>
      </fieldset>
      <fieldset>
        <legend>Configuration</legend>
        <p>
          Clippy keeps its configuration in JSON files. Click these buttons to
          open them in your default JSON editor. After editing, restart Clippy
          to apply the changes.
        </p>
        <button onClick={clippyApi.openStateInEditor}>
          Open Configuration File
        </button>
        <button onClick={clippyApi.openDebugStateInEditor}>
          Open Debug File
        </button>
      </fieldset>
      <fieldset>
        <legend>Delete All Models</legend>
        <p>
          This will delete all models from Clippy. This action is not
          reversible.
        </p>
        <button onClick={clippyApi.deleteAllModels}>Delete All Models</button>
      </fieldset>
    </div>
  );
};
