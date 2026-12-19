import { BrowserRouter } from "react-router-dom";
import { AppProvider, Frame } from "@shopify/polaris";
import enTranslations from "@shopify/polaris/locales/en.json";
import "@shopify/polaris/build/esm/styles.css";
import { AppLayout } from "./components/layout";
import { I18nProvider } from "./i18n/I18nContext";
import Routes from "./Routes";
import "./App.css";

export default function App() {
  return (
    <AppProvider i18n={enTranslations}>
      <I18nProvider>
        <BrowserRouter>
          <Frame>
            <AppLayout>
              <Routes />
            </AppLayout>
          </Frame>
        </BrowserRouter>
      </I18nProvider>
    </AppProvider>
  );
}
