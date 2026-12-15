function getResponsiveTableConfig(isMob) {
  if (isMob) {
    return {
      wrapStyle: "overflow:auto; max-height:calc(100vh - 220px); border:1px solid #000; border-radius:8px;",
      tableStyle: "width:100%; margin:0; border-collapse:collapse;",
      thPadding: "padding:7px 10px;",
      tdPadding: "padding:7px 10px;",
      commentColStyle: "width:100%; white-space:nowrap;",
      commentCellStyle: "white-space:nowrap;"
    };
  }
  return {
    wrapStyle: "overflow-x:hidden; overflow-y:auto; max-height:calc(100vh - 220px); border:1px solid #000; border-radius:8px;",
    tableStyle: "width:100%; margin:0; border-collapse:collapse;",
    thPadding: "padding:6px 7px;",
    tdPadding: "padding:5px 7px;",
    commentColStyle: "width:auto;",
    commentCellStyle: "white-space:normal; word-break:break-word; min-width:110px;"
  };
}
