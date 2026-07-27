const components = {
  subtitle: ['basic-subtitle'],
  title: ['clean-title'],
  keyword: ['cyber-keyword', 'cinema-keyword'],
  transition: ['cut', 'fade'],
  broll: ['fullscreen', 'split', 'picture-in-picture'],
  avatar: ['circle-avatar'],
  slide: ['contain-slide', 'cover-slide']
};

function hasComponent(group, name) {
  return Boolean(components[group]?.includes(name));
}

module.exports = { components, hasComponent };
