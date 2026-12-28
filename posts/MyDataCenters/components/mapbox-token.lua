-- Only public Mapbox tokens may appear in the rendered page.
function Div(el)
  if el.classes:includes("dc-map") then
    local token = os.getenv("MAPBOX_TOKEN") or ""
    if token:match("^pk%.[%w_%-%.]+$") then
      el.attributes["data-mapbox-token"] = token
    end
    return el
  end
end
